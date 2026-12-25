import Metal
import QuartzCore
import UIKit

/// The trial: shows the race that RidePlayer draws, and how quickly it does so.
final class RideController: UIViewController {
    private final class Glass: UIView {
        override class var layerClass: AnyClass { CAMetalLayer.self }
        var metal: CAMetalLayer { layer as! CAMetalLayer }
    }

    private let file: URL
    private let done: () -> Void
    private var player: RidePlayer?
    private let glass = Glass()
    private let words = UILabel()
    private let again = UIButton(type: .system)
    private let share = UIButton(type: .system)
    private var link: CADisplayLink?
    private var coming = 0 // the picture to come
    private var tick: CFTimeInterval = 1.0 / 60 // from one beat of the screen to the next
    private var pace = RidePlayer.Pace()
    private var same: Double?
    private let under = DispatchSemaphore(value: RidePlayer.ahead)
    private let figures = Figures()
    private var told: CFTimeInterval = 0
    private var asleep: [NSObjectProtocol] = []
    #if DEBUG
    private var lines = 0
    #endif

    init(_ file: URL, done: @escaping () -> Void) {
        self.file = file
        self.done = done
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        glass.frame = view.bounds
        glass.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        glass.backgroundColor = .black
        view.addSubview(glass)

        words.numberOfLines = 0
        words.textColor = .white
        words.font = .monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
        words.text = "กำลังเปิดไฟล์…"
        let box = UIView()
        box.backgroundColor = UIColor(white: 0, alpha: 0.62)
        box.layer.cornerRadius = 10
        let close = UIButton(type: .system)
        for (b, name, does) in [(again, "วัดใหม่", #selector(measure)), (share, "ส่งรายงาน", #selector(report)), (close, "กลับไปที่เกม", #selector(leave))] {
            b.setTitle(name, for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 15, weight: .semibold)
            b.tintColor = .white
            b.backgroundColor = UIColor(white: 0, alpha: 0.62)
            b.layer.cornerRadius = 10
            b.addTarget(self, action: does, for: .touchUpInside)
            b.heightAnchor.constraint(equalToConstant: 44).isActive = true
            b.widthAnchor.constraint(equalToConstant: 116).isActive = true
        }
        again.isHidden = true
        share.isHidden = true
        let row = UIStackView(arrangedSubviews: [share, again, close])
        row.spacing = 8
        for v in [box, row] {
            v.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(v)
        }
        words.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(words)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            box.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 8),
            box.topAnchor.constraint(equalTo: safe.topAnchor, constant: 10),
            box.trailingAnchor.constraint(lessThanOrEqualTo: safe.trailingAnchor, constant: -8),
            words.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 12),
            words.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -12),
            words.topAnchor.constraint(equalTo: box.topAnchor, constant: 8),
            words.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -8),
            row.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -8),
            row.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -6),
        ])

        for (name, rest) in [(UIApplication.willResignActiveNotification, true), (UIApplication.didBecomeActiveNotification, false)] {
            asleep.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.link?.isPaused = rest
                    self?.figures.rest()
                }
            })
        }
        load()
    }

    private func load() {
        let file = self.file
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let tell: (String) -> Void = { text in DispatchQueue.main.async { [weak self] in self?.words.text = text } }
            do {
                let player = try RidePlayer(file, tell: tell)
                tell("กำลังเทียบภาพกับเกม…")
                let same = player.compare()
                DispatchQueue.main.async { [weak self] in self?.ready(player, same) }
            } catch {
                DispatchQueue.main.async { [weak self] in
                    self?.words.text = "ทดลองไม่ได้: \(error)"
                    #if DEBUG
                    print("BAD ride: \(error)")
                    print("log END")
                    fflush(stdout)
                    #endif
                }
            }
        }
    }

    private func ready(_ player: RidePlayer, _ same: Double?) {
        self.player = player
        self.same = same
        let l = glass.metal
        l.device = player.device
        l.pixelFormat = RidePlayer.glass
        l.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
        l.framebufferOnly = true
        l.isOpaque = true
        l.drawableSize = CGSize(width: player.ride.size[0], height: player.ride.size[1])
        l.maximumDrawableCount = 3
        share.isHidden = player.notes.isEmpty && player.ride.lack.isEmpty
        #if DEBUG
        print("RIDE \(player.ride.size) \(player.ride.frames.count) pictures, same \(same.map { String(format: "%.4f", $0) } ?? "?"), web \(player.ride.web), lack \(player.ride.lack.keys.sorted()), odd \(player.ride.odd)")
        for n in player.notes { print("RIDE note \(n)") }
        for (name, text) in player.ride.lack { print("LACK \(name) \(try! JSONEncoder().encode(text).base64EncodedString())") }
        if let kept = player.kept { try? kept.write(to: FileManager.default.temporaryDirectory.appendingPathComponent("ride-metal.bgra")) }
        fflush(stdout)
        #endif
        measure()
    }

    // as quickly as it goes, and then on the screen
    @objc private func measure() {
        guard let player else { return }
        link?.invalidate()
        link = nil
        again.isHidden = true
        words.text = "กำลังวัดเต็มกำลัง…"
        for _ in 0 ..< RidePlayer.ahead { under.wait() } // the last ones are through
        for _ in 0 ..< RidePlayer.ahead { under.signal() }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var best = RidePlayer.Pace()
            for _ in 0 ..< 3 {
                let p = player.race(most: player.ride.frames.count, seconds: 4)
                if best.pictures == 0 || p.row < best.row { best = p }
            }
            DispatchQueue.main.async { [weak self] in self?.show(best) }
        }
    }

    private func show(_ best: RidePlayer.Pace) {
        pace = best
        coming = 0
        figures.begin()
        told = CACurrentMediaTime()
        again.isHidden = false
        #if DEBUG
        print("RIDE pace \(best)")
        fflush(stdout)
        #endif
        guard view.window != nil else { return }
        let link = CADisplayLink(target: self, selector: #selector(beat))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    @objc private func beat(_ link: CADisplayLink) {
        guard let player else { return }
        tick = max(0.004, link.targetTimestamp - link.timestamp)
        figures.beat(tick)
        // when the card is behind, the next picture is late, not this app
        if under.wait(timeout: .now()) == .success {
            autoreleasepool {
                guard let drawable = glass.metal.nextDrawable(), let commands = player.queue.makeCommandBuffer() else {
                    under.signal()
                    return
                }
                let t = CACurrentMediaTime()
                player.draw(coming, on: drawable.texture, with: commands)
                let (figures, under) = (self.figures, self.under)
                #if !targetEnvironment(simulator)
                drawable.addPresentedHandler { figures.shown($0.presentedTime) }
                #endif
                commands.addCompletedHandler { c in
                    #if targetEnvironment(simulator)
                    figures.shown(CACurrentMediaTime()) // it does not say when
                    #endif
                    figures.card(c.gpuEndTime - c.gpuStartTime)
                    under.signal()
                }
                commands.present(drawable)
                commands.commit()
                figures.own(CACurrentMediaTime() - t)
                coming = (coming + 1) % player.ride.frames.count
            }
        }
        if link.timestamp - told > 0.5 {
            told = link.timestamp
            tell()
        }
    }

    private func tell() {
        guard let player else { return }
        let f = figures.now()
        let web = player.ride.web
        var text = String(format: "แอปวาดเองด้วย Metal: %.0f ภาพ/วินาที · จอ %.0f Hz · มาช้า %d ใน %d ภาพ", f.rate, f.screen, f.late, f.all)
        text += String(format: "\nภาพละ: CPU %.1f ms · การ์ดจอ %.1f ms", f.own, f.card)
        text += String(format: "\nเต็มกำลัง ภาพละ: Metal %.1f ms · เว็บ %.1f ms (หน้าเกม %.1f คิดเกม %.1f)", pace.row, web.row, web.page, web.game)
        text += "\n\(player.ride.size[0]) × \(player.ride.size[1])"
        if let same { text += String(format: " · ภาพเหมือนเกม %.1f%%", (same * 1000).rounded(.down) / 10) }
        let bad = player.notes.count + player.ride.odd.count
        if bad > 0 { text += " · วาดไม่ได้ \(bad) อย่าง" }
        let heat = ProcessInfo.processInfo.thermalState
        if heat == .serious || heat == .critical { text += " · เครื่องร้อน" }
        if ProcessInfo.processInfo.isLowPowerModeEnabled { text += " · โหมดประหยัดพลังงาน" }
        words.text = text
        #if DEBUG
        lines += 1
        print("RIDE " + text.replacingOccurrences(of: "\n", with: " | "))
        if lines == 4 { print("STEP metal") }
        if lines == 24 { print("log END") }
        fflush(stdout)
        #endif
    }

    // what was missing, for whoever puts it right
    @objc private func report() {
        guard let player else { return }
        let at = FileManager.default.temporaryDirectory.appendingPathComponent("zx6r-metal.json")
        let all: [String: Any] = ["figures": words.text ?? "", "notes": player.notes, "odd": player.ride.odd, "lack": player.ride.lack]
        guard let data = try? JSONSerialization.data(withJSONObject: all), (try? data.write(to: at)) != nil else { return }
        let sheet = UIActivityViewController(activityItems: [at], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = share // iPad
        present(sheet, animated: true)
    }

    @objc private func leave() {
        link?.invalidate()
        link = nil
        for a in asleep { NotificationCenter.default.removeObserver(a) }
        dismiss(animated: true) { [done] in done() }
    }

    /// What reaches the screen, and what it takes: told from several threads.
    private final class Figures: @unchecked Sendable {
        private let lock = NSLock()
        private var times: [CFTimeInterval] = [] // when the last pictures were seen
        private var last: CFTimeInterval = 0
        private var tick: CFTimeInterval = 1.0 / 60
        private var (late, all) = (0, 0)
        private var (ownMean, cardMean) = (0.0, 0.0)

        private func safe<T>(_ f: () -> T) -> T {
            lock.lock()
            defer { lock.unlock() }
            return f()
        }

        func begin() { safe { (times, last, late, all, ownMean, cardMean) = ([], 0, 0, 0, 0, 0) } }
        func rest() { safe { last = 0 } }
        func beat(_ t: CFTimeInterval) { safe { tick += (t - tick) * 0.05 } }
        func own(_ t: Double) { safe { ownMean = ownMean == 0 ? t : ownMean + (t - ownMean) * 0.03 } }
        func card(_ t: Double) { safe { cardMean = cardMean == 0 ? t : cardMean + (t - cardMean) * 0.03 } }
        func shown(_ t: CFTimeInterval) {
            safe {
                guard t > 0 else { return } // was never seen
                all += 1
                times.append(t)
                if times.count > 480 { times.removeFirst(240) }
                // the first second does not count: the screen changes its pace
                if last > 0, all > 120, t - last > tick * 1.5 { late += Int(((t - last) / tick).rounded()) - 1 }
                last = t
            }
        }
        func now() -> (rate: Double, screen: Double, late: Int, all: Int, own: Double, card: Double) {
            safe {
                let t = times.last ?? 0
                let some = times.filter { $0 > t - 1 }
                let rate = some.count > 1 ? Double(some.count - 1) / (some.last! - some.first!) : 0
                return (rate, 1 / tick, late, all, ownMean * 1000, cardMean * 1000)
            }
        }
    }
}
