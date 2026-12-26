import Metal
import QuartzCore
import UIKit

/// One of metal.json (tools/metal-shaders.mjs, tools/app-page.mjs).
struct FarShader: Decodable {
    let inputs: [String: Int]
    let block: Int // bytes of its values
    let maps: [String: [Int]] // the pictures it looks at: which halves (1 corners, 2 pixels), place, how many if it is a list
    let kinds: [String: String]
    let metal: [Int] // the numbers of its two texts
}

struct FarError: Error, CustomStringConvertible {
    let description: String
    init(_ s: String) { description = s }
}

/// Draws the game, under the page. The page writes down for every picture what it
/// would have told the browser's graphics (src/far.js has the list of what can be
/// said), and here Metal does it. Everything happens on one queue, in the order it
/// was written; the page and the app's own thread never wait for it.
final class FarPlayer: @unchecked Sendable {
    final class Glass: UIView {
        override class var layerClass: AnyClass { CAMetalLayer.self }
        var metal: CAMetalLayer { layer as! CAMetalLayer }
    }

    enum Answer {
        case done
        case bytes(Data)
        case missing(Int) // one before it has not come yet: this number
        case failed(String)
    }

    let glass: Glass
    /// It cannot go on: the page has to draw (called on the app's own thread, once).
    var trouble: ((String) -> Void)?

    private static let format = MTLPixelFormat.bgra8Unorm // of the screen
    private static let ahead = 3 // pictures under way at the same time
    // what the corners are read from: 0 the values of the shader, 14 nothing at all, 15… by their place
    private static let nothing = 14
    private static let first = 15

    private let device: MTLDevice
    private let line: MTLCommandQueue
    private let queue = DispatchQueue(label: "far", qos: .userInteractive)
    private let makers = OperationQueue() // shaders are made here, several at a time
    private let screen: CAMetalLayer

    // ---- what the page has told of
    private final class Corners {
        let size: Int
        var made: MTLBuffer?
        // once it changes: as it is now, and in which picture it last did
        var now: UnsafeMutableRawPointer?
        var changed = -1
        var settled = true // "made" is what it is now
        var room: (buffer: MTLBuffer, at: Int, picture: Int)? // where this picture has it
        var plain: [Int: (buffer: MTLBuffer, changed: Int)] = [:] // written out as numbers that Metal can read

        init(_ size: Int, _ made: MTLBuffer?) {
            self.size = size
            self.made = made
        }
        deinit { now?.deallocate() }
        var bytes: UnsafeMutableRawPointer? { now ?? made?.contents() }
    }
    private final class Picture {
        var made: MTLTexture?
        var sampler: MTLSamplerState?
        var wide = 4 // bytes a pixel
        var kind = 0xDE1
        let number: Int
        init(_ number: Int) { self.number = number }
    }
    // what is drawn into and never looked at: on a phone it need not be in the memory
    private final class Store {
        let format: MTLPixelFormat
        let w, h, samples: Int
        var made: MTLTexture?
        var lasting = false
        init(_ format: MTLPixelFormat, _ w: Int, _ h: Int, _ samples: Int) { (self.format, self.w, self.h, self.samples) = (format, w, h, samples) }
    }
    private enum Part { case none, picture(Picture), store(Store) }
    private struct Target { let colour: Part; let level, layer: Int; let depth: Part; let deepLevel, deepLayer: Int; let w, h: Int }
    private final class Shader {
        let name: String
        let known: FarShader
        private let lock = NSLock()
        private var made: [Bool: [MTLFunction]] = [:]
        init(_ name: String, _ known: FarShader) { (self.name, self.known) = (name, known) }

        // for the screen once more the right way up: everything else lies upside
        // down, as WebGL has it
        func functions(_ device: MTLDevice, _ texts: [String], screen: Bool) throws -> [MTLFunction] {
            lock.lock()
            defer { lock.unlock() }
            if let own = made[screen] { return own }
            let how = MTLCompileOptions()
            how.languageVersion = .version2_3
            var both: [MTLFunction] = []
            for (half, n) in known.metal.enumerated() {
                if half == 1, let other = made[!screen] {
                    both.append(other[1])
                    continue
                }
                let text = half == 0 && screen ? texts[n].replacingOccurrences(of: "out.gl_Position.y = -(out.gl_Position.y);", with: "") : texts[n]
                guard let f = try device.makeLibrary(source: text, options: how).makeFunction(name: "main0") else { throw FarError("\(name): ไม่มี main0") }
                both.append(f)
            }
            made[screen] = both
            return both
        }
    }
    private struct Map { let at: Int; let corners, pixels: Bool; let kind: Int }
    private final class Program {
        let shader: Shader
        let maps: [Map]
        let size: Int
        let now: UnsafeMutableRawPointer // its values
        var room: (buffer: MTLBuffer, at: Int, picture: Int)?
        init(_ shader: Shader, _ maps: [Map]) {
            (self.shader, self.maps, size) = (shader, maps, shader.known.block)
            now = .allocate(byteCount: max(16, size), alignment: 16)
            memset(now, 0, max(16, size))
        }
        deinit { now.deallocate() }
    }
    private struct Input { let place, size, type, norm, stride, per, whole: Int }
    private final class Look { // all that a drawing is done with
        let program: Program
        let inputs: [Input]
        let odd: Bool // some of its corners have to be written out first
        let depth: MTLDepthStencilState
        let cull: MTLCullMode
        let front: MTLWinding
        let push: (much: Float, slope: Float)
        let mode: MTLPrimitiveType
        private let ready = DispatchSemaphore(value: 0)
        private var made: MTLRenderPipelineState?
        private var asked = false
        var sort: MTLRenderPipelineDescriptor?
        var other: [Int: MTLRenderPipelineState] = [:]
        var cuts = false, blends = false

        init(program: Program, inputs: [Input], depth: MTLDepthStencilState, cull: MTLCullMode, front: MTLWinding, push: (much: Float, slope: Float), mode: MTLPrimitiveType) {
            self.program = program
            self.inputs = inputs
            self.depth = depth
            self.cull = cull
            self.front = front
            self.push = push
            self.mode = mode
            odd = inputs.contains { FarPlayer.form($0).anew }
        }
        func make(_ state: MTLRenderPipelineState?) {
            made = state
            ready.signal()
        }
        // waits for it, the first time
        var state: MTLRenderPipelineState? {
            if !asked {
                ready.wait()
                asked = true
            }
            return made
        }
    }
    private struct Shape { let index: Corners?; let corners: [(place: Int, from: Corners, at: Int)] }

    private var texts: [String] = []
    private var shaders: [String: Shader] = [:]
    private var corners: [Int: Corners] = [:]
    private var pictures: [Int: Picture] = [:]
    private var stores: [Int: Store] = [:]
    private var targets: [Int: Target] = [:]
    private var programs: [Int: Program] = [:]
    private var looks: [Look?] = []
    private var shapes: [Shape?] = []
    private var samplers: [[Int]: MTLSamplerState] = [:]
    private var depths: [[Int]: MTLDepthStencilState] = [:]
    private var wipers: [[Int]: MTLRenderPipelineState] = [:]
    private var blank: [Int: Picture] = [:] // where a shader looks and there is nothing
    private let zero: MTLBuffer
    private var gone: [(Int, Int)] = [] // after this picture

    // ---- the picture that is being drawn
    private final class Turn { // room for all that changes from one to the next
        var pages: [MTLBuffer] = []
        var page = 0
        var used = 0
    }
    private var turn: Turn?
    private var commands: MTLCommandBuffer?
    private var encoder: MTLRenderCommandEncoder?
    private var blit: MTLBlitCommandEncoder?
    private var into: Target?
    private var drawable: CAMetalDrawable?
    private var paper: MTLTexture? // instead of the screen
    private var kept = false // the page wants to have the pictures itself
    private var picture = 1
    private var upright = false // the screen
    private var view = MTLViewport()
    private var wide = 0
    private var high = 0
    private var begun = false // this picture has been on the screen already
    private var empty = false // nothing of it would be seen
    private var brush: Look?
    // ---- only on this branch: what does each thing cost
    private var mode = 0
    private var lastPicture = Data()
    private var tapeNow = Data()
    private func variant(_ look: Look) -> MTLRenderPipelineState? {
        let want = mode & 2 != 0 ? 1 : mode & 16 != 0 && look.cuts ? 2 : 0
        guard want > 0, let sort = look.sort else { return look.state }
        if let s = look.other[want] { return s }
        _ = look.state
        let d = sort.copy() as! MTLRenderPipelineDescriptor
        do {
            if want == 1 {
                d.fragmentFunction = try device.makeLibrary(source: "#include <metal_stdlib>\nusing namespace metal;\nfragment float4 flat1() { return float4(0.5); }", options: nil).makeFunction(name: "flat1")
            } else {
                let how = MTLCompileOptions()
                how.languageVersion = .version2_3
                d.fragmentFunction = try device.makeLibrary(source: texts[look.program.shader.known.metal[1]].replacingOccurrences(of: "discard_fragment();", with: ""), options: how).makeFunction(name: "main0")
            }
            let s = try device.makeRenderPipelineState(descriptor: d)
            look.other[want] = s
            return s
        } catch {
            print("variant \(want) \(look.program.shader.name): \(error)")
            return look.state
        }
    }
    private func soft(_ p: Picture) -> MTLSamplerState? {
        guard mode & 4 != 0, let s = p.sampler, let key = samplers.first(where: { $0.value === s })?.key else { return p.sampler }
        return sampling(Array(key[0 ... 4]) + [1])
    }
    // count: draws the last picture so many times. Gives ms a picture: by the clock, of the card, for telling it
    private func again(_ count: Int) throws -> Data {
        let last = lastPicture
        _ = try work()
        commit()?.waitUntilCompleted()
        Thread.sleep(forTimeInterval: 0.002)
        let was = safe { figures.card }
        let t = CACurrentMediaTime()
        var told = 0.0
        for _ in 0 ..< count {
            let t = CACurrentMediaTime()
            _ = try autoreleasepool { try play(last) }
            told += CACurrentMediaTime() - t
        }
        _ = try work()
        commit()?.waitUntilCompleted()
        let all = CACurrentMediaTime() - t
        Thread.sleep(forTimeInterval: 0.004)
        let n = Double(count)
        let out: [Float] = [Float(all * 1000 / n), Float((safe { figures.card } - was) * 1000 / n), Float(told * 1000 / n), Float(last.count)]
        return out.withUnsafeBytes { Data($0) }
    }
    private var loaded: Look? // the one the encoder has
    private var shape = -1
    private var laid = -1
    private var values: (buffer: MTLBuffer, at: Int)?
    private var held = [ObjectIdentifier?](repeating: nil, count: 31)
    private var seen = [Int](repeating: -1, count: 64) // which picture is where: 0… for corners, 32… for pixels

    // ---- shared by several threads
    private let lock = NSLock()
    private let under = DispatchSemaphore(value: FarPlayer.ahead)
    private var free: [Turn] = []
    private var drawing = 0 // on their way through here, or through the card
    private var errors = 0
    private var bad: String?
    private var figures = (since: CACurrentMediaTime(), beats: 0, shown: 0, own: 0.0, card: 0.0, late: 0, uneven: 0, known: 0, under: 0.0, waited: 0.0)
    private var worked = 0.0 // until when the card was at work
    private var steps: Steps // when they go to the screen
    private let unit: Double

    // ---- what comes from the page, by its number
    private var next = 1
    private var waiting: [Int: (Data, (Answer) -> Void)] = [:]

    /// nil where there is no Metal
    @MainActor
    init?() {
        guard let device = MTLCreateSystemDefaultDevice(), let line = device.makeCommandQueue(),
              let zero = device.makeBuffer(bytes: [0, 0, 0, 1] as [Float], length: 16) else { return nil }
        self.device = device
        self.line = line
        self.zero = zero
        let unit = 1 / Double(max(60, UIScreen.main.maximumFramesPerSecond))
        self.unit = unit
        steps = Steps(unit: unit, quick: false)
        glass = Glass()
        glass.isUserInteractionEnabled = false
        let l = glass.metal
        l.device = device
        l.pixelFormat = Self.format
        l.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
        l.framebufferOnly = true
        l.isOpaque = true
        l.maximumDrawableCount = 3
        screen = l
        makers.maxConcurrentOperationCount = max(2, ProcessInfo.processInfo.activeProcessorCount - 1)
        makers.qualityOfService = .userInitiated
        for _ in 0 ..< Self.ahead { free.append(Turn()) }
        queue.async { [self] in
            do {
                struct All: Decodable { let texts: [String]; let shaders: [String: FarShader] }
                let all = try JSONDecoder().decode(All.self, from: Data(contentsOf: Bundle.main.resourceURL!.appendingPathComponent("page/metal.json")))
                texts = all.texts
                shaders = Dictionary(uniqueKeysWithValues: all.shaders.map { ($0, Shader($0, $1)) })
                try nothings()
                #if DEBUG
                if Self.tryAll { tried() }
                #endif
            } catch { fail("metal.json: \(error)") }
        }
        let center = NotificationCenter.default
        asleep.append(center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.rest(true) }
        })
        asleep.append(center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.rest(false) }
        })
    }

    private func safe<T>(_ f: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return f()
    }

    #if DEBUG
    // For the trial (../trial.sh): every shader there is, and none of them ends the drawing.
    private static let tryAll = ProcessInfo.processInfo.environment["ZX6R_ALL"] != nil
    private func tried() {
        let (device, texts) = (self.device, self.texts)
        for shader in shaders.values {
            makers.addOperation {
                autoreleasepool {
                    do { _ = try shader.functions(device, texts, screen: false) } catch { print("BAD shader \(shader.name): \("\(error)".prefix(500))") }
                }
            }
        }
        let count = shaders.count
        makers.addBarrierBlock { print("ok   all \(count) shaders have been through Metal") }
    }
    #endif

    private func fail(_ why: String) {
        let first: Bool = safe {
            if bad != nil { return false }
            bad = String(why.prefix(400))
            return true
        }
        guard first else { return }
        print("BAD far: \(why)")
        DispatchQueue.main.async { [weak self] in self?.trouble?(String(why.prefix(400))) }
    }

    // ---- the beat of the screen, on the app's own thread
    private var link: CADisplayLink?
    private var call: ((Double, @escaping () -> Void) -> Void)?
    private var asked = 0 // pictures the page is at
    private var quick = false
    private var asleep: [NSObjectProtocol] = []
    private var resting = false

    /// call(ms, done): asks the page for the picture to be seen then; done once it is through with it
    @MainActor
    func start(_ call: @escaping (Double, @escaping () -> Void) -> Void) {
        self.call = call
        let link = CADisplayLink(target: Beater(self), selector: #selector(Beater.beat))
        link.add(to: .main, forMode: .common)
        self.link = link
        pace(quick)
    }

    /// 120 pictures a second, or 60
    @MainActor
    func pace(_ quick: Bool) {
        if quick != self.quick { safe { steps = Steps(unit: unit, quick: quick) } }
        self.quick = quick
        link?.preferredFrameRateRange = quick ? CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120) : CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
    }

    /// The page is gone, and with it all that was drawn for it.
    @MainActor
    func stop() {
        link?.invalidate()
        link = nil
        call = nil
        trouble = nil
        for a in asleep { NotificationCenter.default.removeObserver(a) }
        asleep = []
        safe { if bad == nil { bad = "ปิดแล้ว" } }
        rest(false)
        glass.removeFromSuperview()
    }

    private final class Beater: NSObject { // a display link holds on to whom it calls
        weak var player: FarPlayer?
        init(_ player: FarPlayer) { self.player = player }
        @objc func beat(_ link: CADisplayLink) { MainActor.assumeIsolated { player?.beat(link) } }
    }

    @MainActor
    private func beat(_ link: CADisplayLink) {
        // when the page or the card is behind, the next picture is late, and not all those after it
        let busy = safe {
            figures.beats += 1
            return drawing
        }
        guard let call, asked < 2, asked + busy < Self.ahead + 1 else {
            safe { figures.late += 1 }
            return
        }
        asked += 1
        call(link.targetTimestamp * 1000) { [weak self] in self?.asked -= 1 }
    }

    /// Out of sight an app may not use the card. What the page still sends waits.
    @MainActor
    private func rest(_ on: Bool) {
        link?.isPaused = on
        guard on != resting else { return }
        resting = on
        if on {
            queue.sync { commit()?.waitUntilScheduled() }
            queue.suspend()
        } else { queue.resume() }
    }

    /// Since it was last asked for: seconds, beats of the screen, pictures, nothing, those
    /// that were late; then, ms a picture: the card, this app; and how many came to the
    /// screen out of step, of how many that is known, how many beats they wait for it,
    /// ms from when the card begins with one until it is through, how hot the phone is (0–3),
    /// and how much of the app's ms it only waited: for the card, or for room on the screen.
    func count() -> [Double] {
        safe {
            let now = CACurrentMediaTime()
            let f = figures
            figures = (now, 0, 0, 0, 0, 0, 0, 0, 0, 0)
            let n = Double(max(1, f.shown))
            return [now - f.since, Double(f.beats), Double(f.shown), 0, Double(f.late), f.card * 1000 / n, f.own * 1000 / n, Double(f.uneven), Double(f.known), steps.timed ? Double(steps.hold) : -1,
                    f.under * 1000 / n, Double(ProcessInfo.processInfo.thermalState.rawValue), f.waited * 1000 / n]
        }
    }

    // ---- what the card does with its time: once a second a picture has the card's own clock
    // read at both ends of every pass
    private struct Cost { var times = 0, corners = 0.0, pixels = 0.0 }
    private final class Clocks {
        static let most = 40 // passes
        let samples: MTLCounterSampleBuffer
        var passes: [Int] = [] // what each of them drew into
        init(_ samples: MTLCounterSampleBuffer) { self.samples = samples }
    }
    private static let reading = "clocks-under-way"
    private var endings = 0
    private lazy var clock: MTLCounterSet? = {
        // the app ended twice while it was doing this: never again
        endings = UserDefaults.standard.integer(forKey: Self.reading)
        guard device.supportsCounterSampling(.atStageBoundary), endings < 2 else { return nil }
        return device.counterSets?.first { $0.name == MTLCommonCounterSet.timestamp.rawValue }
    }()
    private var clocks: Clocks?
    private var clocked = 0.0 // when the last one was
    private var costs: [Int: Cost] = [:]
    private var whole = (pictures: 0, all: 0.0, idle: 0.0)

    private func wind() {
        guard let clock, CACurrentMediaTime() - clocked > 1 else { return }
        clocked = CACurrentMediaTime()
        let d = MTLCounterSampleBufferDescriptor()
        d.counterSet = clock
        d.sampleCount = Clocks.most * 4
        d.storageMode = .shared
        guard let samples = try? device.makeCounterSampleBuffer(descriptor: d) else { return }
        UserDefaults.standard.set(endings + 1, forKey: Self.reading)
        endings = 0
        clocks = Clocks(samples)
    }

    private func read(_ clocks: Clocks, _ c: MTLCommandBuffer) {
        defer { UserDefaults.standard.set(0, forKey: Self.reading) }
        let n = clocks.passes.count * 4
        guard n > 0, c.status == .completed, c.gpuEndTime > c.gpuStartTime, let data = try? clocks.samples.resolveCounterRange(0 ..< n), data.count >= n * 8 else { return }
        let t = data.withUnsafeBytes { raw in (0 ..< n).map { raw.loadUnaligned(fromByteOffset: $0 * 8, as: UInt64.self) } }
        let good = t.filter { $0 != 0 && $0 != UInt64.max } // others could not be read
        guard let first = good.min(), let last = good.max(), last > first else { return }
        let ms = (c.gpuEndTime - c.gpuStartTime) * 1000 / Double(last - first) // of one of its ticks
        var spans: [(UInt64, UInt64)] = []
        func span(_ i: Int) -> Double {
            let (a, b) = (t[i], t[i + 1])
            guard a != 0, a != UInt64.max, b != UInt64.max, b > a else { return 0 }
            spans.append((a, b))
            return Double(b - a) * ms
        }
        let both = clocks.passes.indices.map { (span($0 * 4), span($0 * 4 + 2)) }
        var (busy, end) = (0.0, first)
        for (a, b) in spans.sorted(by: { $0.0 < $1.0 }) where b > end {
            busy += Double(b - max(a, end)) * ms
            end = b
        }
        safe {
            for (id, (corners, pixels)) in zip(clocks.passes, both) {
                costs[id, default: Cost()].times += 1
                costs[id]!.corners += corners
                costs[id]!.pixels += pixels
            }
            whole = (whole.pictures + 1, whole.all + Double(last - first) * ms, whole.idle + Double(last - first) * ms - busy)
        }
    }

    /// Of the pictures whose passes were timed since it was last asked for: how many, ms a
    /// picture, ms of them in which nothing was done; then for all that was drawn into its
    /// number, how often, ms for corners and ms for pixels, in all.
    func passes() -> [Double] {
        safe {
            defer {
                costs = [:]
                whole = (0, 0, 0)
            }
            let n = Double(max(1, whole.pictures))
            return [Double(whole.pictures), whole.all / n, whole.idle / n] + costs.flatMap { [Double($0.key), Double($0.value.times), $0.value.corners, $0.value.pixels] }
        }
    }

    // ---- from the page, in its order
    /// from: the first number that is in it, for one that brings others along.
    /// answer: at once if it waits for one; else when it has been taken.
    func take(_ n: Int, from: Int, asks: Bool, _ data: Data, _ answer: @escaping (Answer) -> Void) {
        safe { drawing += 1 }
        queue.async { [self] in
            defer { safe { drawing -= 1 } }
            if n < next { return answer(.done) } // came along with another
            if from != next { // less: meanwhile some of it has come by itself, and must not be drawn twice
                if asks { return answer(.missing(next)) }
                waiting[n] = (data, answer)
                return
            }
            answer(run(data))
            next = n + 1
            while let (data, answer) = waiting.removeValue(forKey: next) {
                answer(run(data))
                next += 1
            }
            waiting = waiting.filter { $0.key >= next }
        }
    }

    private func run(_ data: Data) -> Answer {
        if let bad = safe({ bad }) { return .failed(bad) }
        let t = CACurrentMediaTime()
        do {
            let got = try autoreleasepool { try play(data) }
            safe { figures.own += CACurrentMediaTime() - t }
            return got.map { Answer.bytes($0) } ?? .done
        } catch {
            fail("\(error)")
            return .failed("\(error)")
        }
    }

    // ---- the tape
    private static func float(_ w: UInt32) -> Double { Double(Float(bitPattern: w)) }
    private static func signed(_ w: UInt32) -> Int { Int(Int32(bitPattern: w)) }

    private func play(_ data: Data) throws -> Data? {
        var answer: Data?
        try data.withUnsafeBytes { raw in
            guard raw.count >= 4, raw.count % 4 == 0, let base = raw.baseAddress else { return }
            var own: UnsafeMutableRawPointer? // words have to begin where words may
            defer { own?.deallocate() }
            if Int(bitPattern: base) & 3 != 0 {
                own = .allocate(byteCount: raw.count, alignment: 16)
                own!.copyMemory(from: base, byteCount: raw.count)
            }
            let tape = (own.map { UnsafeRawPointer($0) } ?? base).assumingMemoryBound(to: UInt32.self)
            let end = raw.count / 4
            var at = 0
            while at < end {
                let what = Int(tape[at] & 255)
                let n = Int(tape[at] >> 8)
                let a = tape + at + 1
                at += 1 + n
                guard at <= end else { throw FarError("ข้อมูลขาดตอน") }
                switch what {
                case 8: try draw(a)
                case 7: value(a, n)
                case 6: show(a, n)
                case 5: shape = Int(a[0])
                case 4: brush = looks[Int(a[0])]
                case 2: see(a)
                case 3: cut(a)
                case 9: change(a)
                case 1: try pass(a)
                case 12: try wipe(a)
                case 10: try paint(a)
                case 11: mips(a)
                case 13: gone.append((Int(a[0]), Int(a[1])))
                case 14: answer = try glance(a)
                case 15: answer = Data(bytes: (0 ..< n).map { a[$0] &+ 1 }, count: n * 4)
                case 0:
                    finish(a, n)
                    if mode & 1 != 0 { lastPicture = data }
                case 99: mode = Int(a[0])
                case 98: answer = try again(Int(a[0]))
                case 20: try buffer(a, n)
                case 21: try texture(a)
                case 22: sampler(a)
                case 23: stores[Int(a[0])] = try Store(Self.known(Int(a[1])).0, Int(a[2]), Int(a[3]), Int(a[4]))
                case 24: try target(a)
                case 25: try program(a, n)
                case 26: try pipe(a, n)
                case 27: form(a, n)
                default: throw FarError("ไม่รู้จักคำสั่ง \(what)")
                }
            }
        }
        // pictures that only come in, while a circuit is made ready: off they go
        if encoder == nil, let t = turn, t.page > 0 || t.used > 1 << 21, drawable == nil { commit() }
        return answer
    }

    // ---- room for what changes, and the card's work
    private static func even(_ n: Int) -> Int { (n + 255) & ~255 }

    private func work() throws -> MTLCommandBuffer {
        if let commands { return commands }
        let t0 = CACurrentMediaTime()
        under.wait() // the card is behind
        safe { figures.waited += CACurrentMediaTime() - t0 }
        guard let c = line.makeCommandBuffer() else {
            under.signal()
            throw FarError("ไม่มีคิวของการ์ดจอ")
        }
        turn = safe { free.popLast() } ?? Turn()
        commands = c
        safe { drawing += 1 }
        wind()
        return c
    }

    private func room(_ size: Int) throws -> (buffer: MTLBuffer, at: Int) {
        _ = try work()
        let t = turn!
        while true {
            if t.page < t.pages.count, t.used + size <= t.pages[t.page].length { break }
            if t.page < t.pages.count, t.used > 0 || t.pages[t.page].length < size {
                if t.used == 0 { t.pages.remove(at: t.page) } else { t.page += 1 }
                t.used = 0
                continue
            }
            guard let b = device.makeBuffer(length: max(4 << 20, Self.even(size)), options: [.storageModeShared, .cpuCacheModeWriteCombined]) else { throw FarError("หน่วยความจำไม่พอ") }
            t.pages.append(b)
        }
        let at = t.used
        t.used += Self.even(size)
        return (t.pages[t.page], at)
    }

    private func closeEncoders() {
        encoder?.endEncoding()
        encoder = nil
        blit?.endEncoding()
        blit = nil
        into = nil
    }

    private func copies() throws -> MTLBlitCommandEncoder {
        if let blit { return blit }
        encoder?.endEncoding()
        encoder = nil
        into = nil
        guard let b = try work().makeBlitCommandEncoder() else { throw FarError("คัดลอกไม่ได้") }
        blit = b
        return b
    }

    // hands over what there is to the card; due: when the picture should be seen, 0: at once
    @discardableResult
    private func commit(due: Double = 0) -> MTLCommandBuffer? {
        closeEncoders()
        guard let c = commands, let t = turn else { return nil }
        let shown = drawable != nil
        if let drawable {
            let at = due > 0 ? safe { steps.time(for: due) } : nil
            #if !targetEnvironment(simulator)
            if due > 0 { drawable.addPresentedHandler { [weak self] d in self?.seen(d.presentedTime, due) } }
            #endif
            if let at, at > CACurrentMediaTime() { c.present(drawable, atTime: at) } else { c.present(drawable) }
        }
        drawable = nil
        let clocks = self.clocks
        self.clocks = nil
        c.addCompletedHandler { [weak self] c in
            if let clocks { self?.read(clocks, c) }
            self?.through(c, t, shown, due)
        }
        c.commit()
        commands = nil
        turn = nil
        picture += 1 // what was put into its room is not there for the next one
        return c
    }

    private func seen(_ at: Double, _ due: Double) {
        let now = CACurrentMediaTime()
        safe {
            if at > 0 { figures.known += 1 }
            if steps.seen(at, for: due, now: now) { figures.uneven += 1 }
        }
    }

    private func through(_ c: MTLCommandBuffer, _ t: Turn, _ shown: Bool, _ due: Double) {
        // no more of it than was needed this time
        if t.pages.count > t.page + 2 { t.pages.removeLast(t.pages.count - t.page - 2) }
        t.page = 0
        t.used = 0
        let many: Int = safe {
            free.append(t)
            drawing -= 1
            if shown { figures.shown += 1 }
            if shown, due > 0, c.gpuEndTime > 0 { steps.done(c.gpuEndTime, for: due) }
            // it begins with the next one while it is still at this one: that time counts once
            figures.card += max(0, c.gpuEndTime - max(c.gpuStartTime, worked))
            figures.under += max(0, c.gpuEndTime - c.gpuStartTime)
            worked = max(worked, c.gpuEndTime)
            if c.status == .error { errors += 1 } else if shown { errors = 0 }
            return errors
        }
        under.signal()
        guard let e = c.error else { return }
        print("far: \(e)")
        if many >= 3 { fail("การ์ดจอ: \(e.localizedDescription)") }
    }

    // the end of a picture
    private func finish(_ a: UnsafePointer<UInt32>, _ n: Int) {
        commit(due: n > 2 ? Double(bitPattern: UInt64(a[1]) | UInt64(a[2]) << 32) / 1000 : 0)
        begun = false
        for (what, id) in gone {
            switch what {
            case 1:
                corners[id]?.made = nil
                corners[id]?.plain = [:]
                corners[id] = nil
            case 2:
                pictures[id]?.made = nil
                pictures[id] = nil
            default:
                stores[id]?.made = nil
                stores[id] = nil
            }
        }
        gone.removeAll(keepingCapacity: true)
    }

    // ---- corners
    private func buffer(_ a: UnsafePointer<UInt32>, _ n: Int) throws {
        let size = Int(a[1])
        let made = n > 3 ? device.makeBuffer(bytes: a + 3, length: max(16, size), options: .storageModeShared) : device.makeBuffer(length: max(16, size), options: .storageModeShared)
        guard let made else { throw FarError("หน่วยความจำไม่พอ") }
        if let b = corners[Int(a[0])], b.size == size { // told anew
            keep(b)
            memcpy(b.now!, made.contents(), size)
        } else if let old = corners[Int(a[0])] { // with another size: those that read it have to find it
            old.now?.deallocate()
            old.now = nil
            old.made = nil
            corners[Int(a[0])] = Corners(size, made)
            for i in shapes.indices { shapes[i] = shapes[i].map { s in
                Shape(index: s.index === old ? corners[Int(a[0])] : s.index, corners: s.corners.map { $0.from === old ? ($0.place, corners[Int(a[0])]!, $0.at) : $0 })
            } }
        } else { corners[Int(a[0])] = Corners(size, made) }
        laid = -1
    }

    // its present state is kept apart from what the card may still be reading
    private func keep(_ b: Corners) {
        if b.now == nil {
            b.now = .allocate(byteCount: max(16, b.size), alignment: 16)
            if let made = b.made { memcpy(b.now!, made.contents(), b.size) }
        }
        b.changed = picture
        b.settled = false
        b.room = nil
        laid = -1
    }

    private func change(_ a: UnsafePointer<UInt32>) {
        guard let b = corners[Int(a[0])] else { return }
        let (from, n) = (Int(a[1]), Int(a[2]))
        guard from + n <= b.size else { return }
        keep(b)
        memcpy(b.now! + from, a + 3, n)
    }

    // where the card finds it in this picture
    private func spot(_ b: Corners) throws -> (buffer: MTLBuffer, at: Int) {
        guard let made = b.made else { throw FarError("จุดมุมหายไป") }
        if b.settled { return (made, 0) }
        // nothing that is still under way reads the old one
        if picture - b.changed > Self.ahead + 1 {
            memcpy(made.contents(), b.now!, b.size)
            b.settled = true
            return (made, 0)
        }
        if let r = b.room, r.picture == picture { return (r.buffer, r.at) }
        let r = try room(b.size)
        memcpy(r.buffer.contents() + r.at, b.now!, b.size)
        b.room = (r.buffer, r.at, picture)
        return r
    }

    // the same for numbers of a kind that Metal does not read: written out as plain ones
    private func plain(_ b: Corners, _ i: Input, _ at: Int) throws -> MTLBuffer {
        let key = ((at << 8 | i.stride) << 3 | i.size) << 5 | (i.type - 0x1400) << 1 | i.norm
        if let p = b.plain[key], p.changed == b.changed { return p.buffer }
        guard let bytes = b.bytes else { throw FarError("จุดมุมหายไป") }
        let new = Self.floats(bytes + at, b.size - at, i)
        guard let made = device.makeBuffer(bytes: new, length: new.count * 4, options: .storageModeShared) else { throw FarError("หน่วยความจำไม่พอ") }
        b.plain[key] = (made, b.changed)
        return made
    }

    private func form(_ a: UnsafePointer<UInt32>, _ n: Int) {
        let id = Int(a[0])
        while shapes.count <= id { shapes.append(nil) }
        shapes[id] = Shape(index: corners[Int(a[1])], corners: stride(from: 2, to: n, by: 3).compactMap { k in
            corners[Int(a[k + 1])].map { (Int(a[k]), $0, Int(a[k + 2])) }
        })
    }

    // ---- pictures
    private static func known(_ format: Int) throws -> (MTLPixelFormat, Int) {
        switch format {
        case 0x8058: return (.rgba8Unorm, 4)
        case 0x8C43: return (.rgba8Unorm_srgb, 4)
        case 0x881A: return (.rgba16Float, 8)
        case 0x8814: return (.rgba32Float, 16)
        case 0x8229: return (.r8Unorm, 1)
        case 0x822B: return (.rg8Unorm, 2)
        case 0x822D: return (.r16Float, 2)
        case 0x822F: return (.rg16Float, 4)
        case 0x822E: return (.r32Float, 4)
        case 0x8230: return (.rg32Float, 8)
        default:
            if deep(format) { return (.depth32Float, 4) }
            throw FarError("ภาพแบบ \(String(format, radix: 16))")
        }
    }
    private static func deep(_ format: Int) -> Bool { [0x81A5, 0x81A6, 0x8CAC, 0x88F0, 0x8CAD].contains(format) }

    private func texture(_ a: UnsafePointer<UInt32>) throws {
        let id = Int(a[0])
        let p = pictures[id] ?? Picture(id)
        let (kind, format) = (Int(a[1]), try Self.known(Int(a[2])))
        let d = MTLTextureDescriptor()
        d.textureType = kind == 0x8513 ? .typeCube : kind == 0x806F ? .type3D : kind == 0x8C1A ? .type2DArray : .type2D
        d.pixelFormat = format.0
        d.width = Int(a[3])
        d.height = Int(a[4])
        if kind == 0x806F { d.depth = Int(a[5]) } else if kind == 0x8C1A { d.arrayLength = Int(a[5]) }
        d.mipmapLevelCount = Int(a[6])
        d.usage = [.shaderRead, .renderTarget]
        d.storageMode = .private
        guard let made = device.makeTexture(descriptor: d) else { throw FarError("หน่วยความจำไม่พอ") }
        (p.made, p.wide, p.kind) = (made, format.1, kind)
        if p.sampler == nil { p.sampler = sampling([0x2901, 0x2901, 0x2901, 0x2600, 0x2600, 1]) }
        pictures[id] = p
        for i in seen.indices where seen[i] == id { seen[i] = -1 }
    }

    private func sampler(_ a: UnsafePointer<UInt32>) {
        guard let p = pictures[Int(a[0])] else { return }
        var key = (1 ... 6).map { Int(a[$0]) }
        if p.made?.pixelFormat == .depth32Float { key = Array(key[0 ... 2]) + [0x2600, 0x2600, 1] } // a phone does not blend these
        p.sampler = sampling(key)
        for i in seen.indices where seen[i] == p.number { seen[i] = -1 }
    }

    // wrap x, y, z, smaller, larger, how finely at a flat angle
    private func sampling(_ key: [Int]) -> MTLSamplerState? {
        if let s = samplers[key] { return s }
        let wrap = { (w: Int) -> MTLSamplerAddressMode in w == 0x2901 ? .repeat : w == 0x8370 ? .mirrorRepeat : .clampToEdge }
        let d = MTLSamplerDescriptor()
        d.sAddressMode = wrap(key[0])
        d.tAddressMode = wrap(key[1])
        d.rAddressMode = wrap(key[2])
        d.minFilter = [0x2600, 0x2700, 0x2702].contains(key[3]) ? .nearest : .linear
        d.mipFilter = key[3] < 0x2700 ? .notMipmapped : key[3] < 0x2702 ? .nearest : .linear
        d.magFilter = key[4] == 0x2600 ? .nearest : .linear
        d.maxAnisotropy = max(1, min(16, key[5]))
        let s = device.makeSamplerState(descriptor: d)
        samplers[key] = s
        return s
    }

    private func nothings() throws {
        for kind in [0xDE1, 0x8513, 0x806F, 0x8C1A] {
            let d = MTLTextureDescriptor()
            d.textureType = kind == 0x8513 ? .typeCube : kind == 0x806F ? .type3D : kind == 0x8C1A ? .type2DArray : .type2D
            d.pixelFormat = .rgba8Unorm
            d.usage = .shaderRead
            d.storageMode = .shared
            guard let made = device.makeTexture(descriptor: d) else { throw FarError("หน่วยความจำไม่พอ") }
            for side in 0 ..< (kind == 0x8513 ? 6 : 1) {
                made.replace(region: MTLRegionMake3D(0, 0, 0, 1, 1, 1), mipmapLevel: 0, slice: side, withBytes: [UInt8](repeating: 0, count: 4), bytesPerRow: 4, bytesPerImage: 4)
            }
            let p = Picture(-kind)
            p.made = made
            p.sampler = sampling([0x2901, 0x2901, 0x2901, 0x2600, 0x2600, 1])
            blank[kind] = p
        }
    }

    private func paint(_ a: UnsafePointer<UInt32>) throws {
        guard let p = pictures[Int(a[0])], let made = p.made else { return }
        let (level, layer, x, y, w, h) = (Int(a[1]), Int(a[2]), Int(a[3]), Int(a[4]), Int(a[5]), Int(a[6]))
        guard w > 0, h > 0 else { return }
        let size = w * h * p.wide
        let r = try room(size)
        memcpy(r.buffer.contents() + r.at, a + 7, size)
        let deep = p.kind == 0x806F
        try copies().copy(from: r.buffer, sourceOffset: r.at, sourceBytesPerRow: w * p.wide, sourceBytesPerImage: size, sourceSize: MTLSize(width: w, height: h, depth: 1),
                          to: made, destinationSlice: deep ? 0 : layer, destinationLevel: level, destinationOrigin: MTLOrigin(x: x, y: y, z: deep ? layer : 0))
    }

    private func mips(_ a: UnsafePointer<UInt32>) {
        guard let made = pictures[Int(a[0])]?.made, made.mipmapLevelCount > 1 else { return }
        try? copies().generateMipmaps(for: made)
    }

    // ---- where it draws to
    private func target(_ a: UnsafePointer<UInt32>) throws {
        let id = Int(a[0])
        if id == 0 { kept = a[1] == 1 }
        func part(_ kind: UInt32, _ what: UInt32) throws -> Part {
            guard id > 0, kind > 0 else { return .none }
            if kind == 1, let p = pictures[Int(what)] { return .picture(p) }
            if kind == 2, let s = stores[Int(what)] { return .store(s) }
            throw FarError("ไม่มีที่วาด \(what)")
        }
        targets[id] = Target(colour: try part(a[1], a[2]), level: Int(a[3]), layer: Int(a[4]), depth: try part(a[5], a[6]), deepLevel: Int(a[7]), deepLayer: Int(a[8]), w: Int(a[9]), h: Int(a[10]))
    }

    // lasting: it has to be there when this pass is over, or was there before it
    private func made(_ part: Part, lasting: Bool) throws -> MTLTexture? {
        switch part {
        case .none: return nil
        case .picture(let p): return p.made
        case .store(let s):
            if let t = s.made, s.lasting || !lasting { return t }
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: s.format, width: s.w, height: s.h, mipmapped: false)
            if s.samples > 1 {
                d.textureType = .type2DMultisample
                d.sampleCount = s.samples
            }
            d.usage = .renderTarget
            #if targetEnvironment(simulator)
            d.storageMode = .private
            #else
            d.storageMode = lasting ? .private : .memoryless
            #endif
            guard let t = device.makeTexture(descriptor: d) else { throw FarError("หน่วยความจำไม่พอ") }
            s.made = t
            s.lasting = lasting
            return t
        }
    }

    private func sheet(_ w: Int, _ h: Int) throws -> MTLTexture {
        if let paper, paper.width == w, paper.height == h { return paper }
        let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: Self.format, width: w, height: h, mipmapped: false)
        d.usage = [.renderTarget, .shaderRead]
        d.storageMode = .private
        guard let t = device.makeTexture(descriptor: d) else { throw FarError("หน่วยความจำไม่พอ") }
        paper = t
        return t
    }

    private static let after: [MTLStoreAction] = [.dontCare, .store, .multisampleResolve, .storeAndMultisampleResolve]

    private func pass(_ a: UnsafePointer<UInt32>) throws {
        closeEncoders()
        guard let t = targets[Int(a[0])] else { throw FarError("ไม่มีที่วาด \(a[0])") }
        let commands = try work()
        upright = a[0] == 0
        let d = MTLRenderPassDescriptor()
        let c = d.colorAttachments[0]!
        if upright {
            if !kept, mode & 1 == 0 {
                paper = nil
                let size = CGSize(width: t.w, height: t.h)
                if screen.drawableSize != size {
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    screen.drawableSize = size
                    CATransaction.commit()
                }
                if drawable == nil {
                    let t0 = CACurrentMediaTime()
                    drawable = screen.nextDrawable()
                    safe { figures.waited += CACurrentMediaTime() - t0 }
                }
            }
            if let drawable { c.texture = drawable.texture } else { c.texture = try sheet(t.w, t.h) }
        } else {
            c.texture = try made(t.colour, lasting: a[1] == 0 || a[2] & 1 == 1)
            c.level = t.level
            if c.texture?.textureType == .type3D { c.depthPlane = t.layer } else { c.slice = t.layer }
        }
        if c.texture != nil {
            c.loadAction = a[1] == 0 || (a[1] == 2 && upright && begun) ? .load : a[1] == 1 ? .clear : .dontCare
            if upright { begun = true }
            c.clearColor = MTLClearColor(red: Self.float(a[6]), green: Self.float(a[7]), blue: Self.float(a[8]), alpha: Self.float(a[9]))
            c.storeAction = Self.after[Int(a[2] & 3)]
            if a[2] & 2 != 0 {
                guard let to = targets[Int(a[3])], let into = try made(to.colour, lasting: true) else { throw FarError("ไม่มีที่รวมภาพ") }
                c.resolveTexture = into
                c.resolveLevel = to.level
                c.resolveSlice = to.layer
            }
        }
        if !upright, let depth = try made(t.depth, lasting: a[4] == 0 || a[5] == 1) {
            let e = d.depthAttachment!
            e.texture = depth
            e.level = t.deepLevel
            e.slice = t.deepLayer
            e.loadAction = a[4] == 0 ? .load : a[4] == 1 ? .clear : .dontCare
            e.storeAction = a[5] == 1 ? .store : .dontCare
            e.clearDepth = Self.float(a[10])
        }
        if let clocks, clocks.passes.count < Clocks.most, let s = d.sampleBufferAttachments[0] {
            let i = clocks.passes.count * 4
            s.sampleBuffer = clocks.samples
            s.startOfVertexSampleIndex = i
            s.endOfVertexSampleIndex = i + 1
            s.startOfFragmentSampleIndex = i + 2
            s.endOfFragmentSampleIndex = i + 3
            clocks.passes.append(Int(a[0]))
        }
        guard let e = commands.makeRenderCommandEncoder(descriptor: d) else { throw FarError("เริ่มวาดไม่ได้") }
        e.setVertexBuffer(zero, offset: 0, index: Self.nothing)
        encoder = e
        into = t
        (wide, high) = (t.w, t.h)
        laid = -1
        values = nil
        loaded = nil
        empty = false
        for i in held.indices { held[i] = nil }
        for i in seen.indices { seen[i] = -1 }
    }

    private func see(_ a: UnsafePointer<UInt32>) {
        let (x, y, w, h) = (Self.signed(a[0]), Self.signed(a[1]), Int(a[2]), Int(a[3]))
        view = MTLViewport(originX: Double(x), originY: Double(upright ? high - y - h : y), width: Double(w), height: Double(h), znear: 0, zfar: 1)
        encoder?.setViewport(view)
    }

    private func cut(_ a: UnsafePointer<UInt32>) {
        let (x, w, h) = (Self.signed(a[0]), Self.signed(a[2]), Self.signed(a[3]))
        let y = upright ? high - Self.signed(a[1]) - h : Self.signed(a[1])
        let (x0, y0) = (min(max(0, x), wide), min(max(0, y), high))
        let (x1, y1) = (min(max(x0, x + w), wide), min(max(y0, y + h), high))
        empty = x1 <= x0 || y1 <= y0
        if !empty { encoder?.setScissorRect(MTLScissorRect(x: x0, y: y0, width: x1 - x0, height: y1 - y0)) }
    }

    // ---- shaders, and what goes with them
    private static let samples: [String: Int] = ["sampler2D": 0xDE1, "sampler2DShadow": 0xDE1, "samplerCube": 0x8513, "sampler3D": 0x806F, "sampler2DArray": 0x8C1A]

    private func program(_ a: UnsafePointer<UInt32>, _ n: Int) throws {
        let half = { (w: UInt32) -> String in
            let s = String(w, radix: 16)
            return String(repeating: "0", count: 8 - s.count) + s
        }
        let name = half(a[1]) + half(a[2])
        guard let shader = shaders[name] else { throw FarError("ไม่มีเชดเดอร์ \(name)") }
        var kinds: [Int: Int] = [:]
        for (name, m) in shader.known.maps { for i in 0 ..< max(1, m.count > 2 ? m[2] : 1) { kinds[m[1] + i] = Self.samples[shader.known.kinds[name] ?? ""] ?? 0xDE1 } }
        programs[Int(a[0])] = Program(shader, (3 ..< max(3, n)).map { i in
            let (at, halves) = (Int(a[i] & 255), a[i] >> 8)
            return Map(at: at, corners: halves & 1 != 0, pixels: halves & 2 != 0, kind: kinds[at] ?? 0xDE1)
        })
        let (device, texts) = (self.device, self.texts)
        makers.addOperation { _ = try? shader.functions(device, texts, screen: false) } // a head start
    }

    private func pipe(_ a: UnsafePointer<UInt32>, _ n: Int) throws {
        let id = Int(a[0])
        guard let program = programs[Int(a[1])] else { throw FarError("ไม่มีโปรแกรม \(a[1])") }
        let (deepThere, screen) = (a[22] == 1, a[23] == 1)
        let inputs = stride(from: 24, to: n, by: 7).map { i in
            Input(place: Int(a[i]), size: Int(a[i + 1]), type: Int(a[i + 2]), norm: Int(a[i + 3]), stride: Int(a[i + 4]), per: Int(a[i + 5]), whole: Int(a[i + 6]))
        }
        let key = deepThere && a[11] == 1 ? [Int(a[12]), Int(a[13])] : [0x207, 0]
        if depths[key] == nil {
            let d = MTLDepthStencilDescriptor()
            d.depthCompareFunction = MTLCompareFunction(rawValue: UInt(key[0] - 0x200)) ?? .always // both count them alike
            d.isDepthWriteEnabled = key[1] == 1
            depths[key] = device.makeDepthStencilState(descriptor: d)
        }
        let modes: [Int: MTLPrimitiveType] = [0: .point, 1: .line, 3: .lineStrip, 4: .triangle, 5: .triangleStrip]
        guard let mode = modes[Int(a[2])], let depth = depths[key] else { throw FarError("รูปแบบการวาด \(a[2])") }
        // upside down, what ran one way round runs the other
        let left = (a[15] == 0x901) != !screen
        let push: (much: Float, slope: Float) = a[16] == 1 ? (much: Float(bitPattern: a[18]), slope: Float(bitPattern: a[17])) : (much: 0, slope: 0)
        let look = Look(program: program, inputs: inputs, depth: depth, cull: a[14] == 0 ? .none : a[14] == 0x404 ? .front : .back, front: left ? .counterClockwise : .clockwise, push: push, mode: mode)
        while looks.count <= id { looks.append(nil) }
        looks[id] = look

        let d = MTLRenderPipelineDescriptor()
        let samples = Int(a[21])
        d.rasterSampleCount = max(1, samples)
        d.isAlphaToCoverageEnabled = a[19] == 1 && samples > 1
        d.depthAttachmentPixelFormat = deepThere ? .depth32Float : .invalid
        let c = d.colorAttachments[0]!
        c.pixelFormat = try screen ? Self.format : a[20] == 0 ? .invalid : Self.known(Int(a[20])).0
        c.writeMask = []
        for (bit, one) in [MTLColorWriteMask.red, .green, .blue, .alpha].enumerated() where a[10] & (1 << UInt32(bit)) != 0 { c.writeMask.insert(one) }
        if a[3] == 1 {
            c.isBlendingEnabled = true
            c.rgbBlendOperation = Self.operation(Int(a[4]))
            c.alphaBlendOperation = Self.operation(Int(a[5]))
            c.sourceRGBBlendFactor = Self.factor(Int(a[6]))
            c.destinationRGBBlendFactor = Self.factor(Int(a[7]))
            c.sourceAlphaBlendFactor = Self.factor(Int(a[8]))
            c.destinationAlphaBlendFactor = Self.factor(Int(a[9]))
        }
        let shader = program.shader
        d.vertexDescriptor = Self.describe(shader.known, inputs)
        (look.sort, look.cuts, look.blends) = (d, texts[shader.known.metal[1]].contains("discard_fragment()"), a[3] == 1)
        let (device, texts) = (self.device, self.texts)
        makers.addOperation { [weak self] in
            autoreleasepool {
                do {
                    let both = try shader.functions(device, texts, screen: screen)
                    d.vertexFunction = both[0]
                    d.fragmentFunction = both[1]
                    look.make(try device.makeRenderPipelineState(descriptor: d))
                } catch {
                    look.make(nil)
                    #if DEBUG
                    if Self.tryAll {
                        print("BAD pipe \(shader.name): \("\(error)".prefix(500))")
                        return
                    }
                    #endif
                    self?.fail("\(shader.name): \(error)")
                }
            }
        }
    }

    private static func describe(_ known: FarShader, _ inputs: [Input]) -> MTLVertexDescriptor {
        let v = MTLVertexDescriptor()
        for (name, number) in known.inputs {
            for place in number ..< number + (name == "instanceMatrix" ? 4 : 1) {
                let a = v.attributes[place]!
                a.offset = 0
                guard let own = inputs.first(where: { $0.place == place }) else { // always 0, 0, 0, 1
                    a.format = .float4
                    a.bufferIndex = nothing
                    let l = v.layouts[nothing]!
                    l.stride = 16
                    l.stepFunction = .constant
                    l.stepRate = 0
                    continue
                }
                let how = form(own)
                a.format = how.format
                a.bufferIndex = first + place
                let l = v.layouts[first + place]!
                l.stride = how.stride
                l.stepFunction = own.per > 0 ? .perInstance : .perVertex
                l.stepRate = max(1, own.per)
            }
        }
        return v
    }

    private static func operation(_ n: Int) -> MTLBlendOperation {
        switch n {
        case 0x800A: return .subtract
        case 0x800B: return .reverseSubtract
        case 0x8007: return .min
        case 0x8008: return .max
        default: return .add
        }
    }

    private static func factor(_ n: Int) -> MTLBlendFactor {
        switch n {
        case 0: return .zero
        case 0x300: return .sourceColor
        case 0x301: return .oneMinusSourceColor
        case 0x302: return .sourceAlpha
        case 0x303: return .oneMinusSourceAlpha
        case 0x304: return .destinationAlpha
        case 0x305: return .oneMinusDestinationAlpha
        case 0x306: return .destinationColor
        case 0x307: return .oneMinusDestinationColor
        case 0x308: return .sourceAlphaSaturated
        default: return .one
        }
    }

    // How Metal reads the numbers of a corner. anew: it cannot, they are written
    // out as plain ones first.
    private static func form(_ i: Input) -> (format: MTLVertexFormat, stride: Int, anew: Bool) {
        let plain: [MTLVertexFormat] = [.float, .float2, .float3, .float4]
        if i.type == 0x1406 { return (plain[i.size - 1], i.stride == 0 ? i.size * 4 : i.stride, false) }
        let small: [MTLVertexFormat]
        switch i.type {
        case 0x1400: small = [.charNormalized, .char2Normalized, .char3Normalized, .char4Normalized]
        case 0x1401: small = [.ucharNormalized, .uchar2Normalized, .uchar3Normalized, .uchar4Normalized]
        case 0x1402: small = [.shortNormalized, .short2Normalized, .short3Normalized, .short4Normalized]
        case 0x1403: small = [.ushortNormalized, .ushort2Normalized, .ushort3Normalized, .ushort4Normalized]
        default: small = []
        }
        if i.norm == 1, i.whole == 0, !small.isEmpty {
            let own = i.stride == 0 ? i.size * (i.type < 0x1402 ? 1 : 2) : i.stride
            if own % 4 == 0 { return (small[i.size - 1], own, false) }
        }
        return (plain[i.size - 1], i.size * 4, true)
    }

    private static func floats(_ from: UnsafeRawPointer, _ length: Int, _ i: Input) -> [Float] {
        let (size, norm) = (i.size, i.norm == 1)
        let wide = i.type < 0x1402 ? 1 : i.type < 0x1404 ? 2 : 4
        let own = i.stride == 0 ? size * wide : i.stride
        let n = length < size * wide ? 0 : (length - size * wide) / own + 1
        var out = [Float](repeating: 0, count: max(1, n * size))
        for c in 0 ..< n {
            for k in 0 ..< size {
                let p = from + c * own + k * wide
                switch i.type {
                case 0x1400: out[c * size + k] = norm ? max(-1, Float(p.load(as: Int8.self)) / 127) : Float(p.load(as: Int8.self))
                case 0x1401: out[c * size + k] = norm ? Float(p.load(as: UInt8.self)) / 255 : Float(p.load(as: UInt8.self))
                case 0x1402: out[c * size + k] = norm ? max(-1, Float(p.loadUnaligned(as: Int16.self)) / 32767) : Float(p.loadUnaligned(as: Int16.self))
                case 0x1403: out[c * size + k] = norm ? Float(p.loadUnaligned(as: UInt16.self)) / 65535 : Float(p.loadUnaligned(as: UInt16.self))
                case 0x1404: out[c * size + k] = Float(p.loadUnaligned(as: Int32.self))
                default: out[c * size + k] = Float(p.loadUnaligned(as: UInt32.self))
                }
            }
        }
        return out
    }

    // ---- drawing
    private func value(_ a: UnsafePointer<UInt32>, _ n: Int) {
        guard let p = programs[Int(a[0] >> 16)] else { return }
        let from = Int(a[0] & 0xFFFF) * 4
        guard from + (n - 1) * 4 <= p.size else { return }
        memcpy(p.now + from, a + 1, (n - 1) * 4)
        p.room = nil
    }

    private func show(_ a: UnsafePointer<UInt32>, _ n: Int) {
        guard let encoder, let brush else { return }
        for (i, m) in brush.program.maps.enumerated() where i < n {
            let own = a[i] == 0 ? nil : pictures[Int(a[i])]
            guard let p = own?.made == nil || own?.kind != m.kind || mode & 256 != 0 ? blank[m.kind] : own else { continue }
            if m.corners, seen[m.at] != p.number {
                seen[m.at] = p.number
                encoder.setVertexTexture(p.made, index: m.at)
                encoder.setVertexSamplerState(p.sampler, index: m.at)
            }
            if m.pixels, seen[32 + m.at] != p.number {
                seen[32 + m.at] = p.number
                encoder.setFragmentTexture(p.made, index: m.at)
                encoder.setFragmentSamplerState(soft(p), index: m.at)
            }
        }
    }

    private func bind(_ b: MTLBuffer, _ at: Int, _ slot: Int, _ encoder: MTLRenderCommandEncoder) {
        let who = ObjectIdentifier(b)
        if held[slot] == who { encoder.setVertexBufferOffset(at, index: slot) } else {
            held[slot] = who
            encoder.setVertexBuffer(b, offset: at, index: slot)
        }
    }

    private func draw(_ a: UnsafePointer<UInt32>) throws {
        let (n, from, times, type) = (Int(a[0]), Int(a[1]), Int(a[2]), a[3])
        guard let encoder, !empty, n > 0, times > 0, let look = brush, shape >= 0, shape < shapes.count, let form = shapes[shape], let state = variant(look) else { return }
        if mode & 32 != 0, look.blends, high > 300 { return }
        if mode & 64 != 0, look.cuts { return }
        if mode & 128 != 0, case .store(let s) = into?.colour ?? Part.none, s.samples > 1 { return }
        if mode & 8 != 0 { encoder.setScissorRect(MTLScissorRect(x: 0, y: 0, width: 1, height: 1)) }
        if loaded !== look {
            if loaded == nil || loaded!.odd || look.odd { laid = -1 }
            encoder.setRenderPipelineState(state)
            encoder.setDepthStencilState(look.depth)
            encoder.setCullMode(look.cull)
            encoder.setFrontFacing(look.front)
            encoder.setDepthBias(look.push.much, slopeScale: look.push.slope, clamp: 0)
            loaded = look
        }
        let p = look.program
        if p.size > 0 {
            if p.room == nil || p.room!.picture != picture {
                let r = try room(p.size)
                memcpy(r.buffer.contents() + r.at, p.now, p.size)
                p.room = (r.buffer, r.at, picture)
            }
            let r = p.room!
            if values == nil || values!.buffer !== r.buffer {
                encoder.setVertexBuffer(r.buffer, offset: r.at, index: 0)
                encoder.setFragmentBuffer(r.buffer, offset: r.at, index: 0)
                values = (r.buffer, r.at)
            } else if values!.at != r.at {
                encoder.setVertexBufferOffset(r.at, index: 0)
                encoder.setFragmentBufferOffset(r.at, index: 0)
                values!.at = r.at
            }
        }
        if laid != shape {
            for c in form.corners {
                if look.odd, let own = look.inputs.first(where: { $0.place == c.place }), Self.form(own).anew {
                    bind(try plain(c.from, own, c.at), 0, Self.first + c.place, encoder)
                    continue
                }
                let s = try spot(c.from)
                bind(s.buffer, s.at + c.at, Self.first + c.place, encoder)
            }
            laid = shape
        }
        if type != 0 {
            guard type == 0x1403 || type == 0x1405, let index = form.index else { throw FarError("ลำดับมุมชนิด \(type)") }
            let s = try spot(index)
            encoder.drawIndexedPrimitives(type: look.mode, indexCount: n, indexType: type == 0x1405 ? .uint32 : .uint16, indexBuffer: s.buffer, indexBufferOffset: s.at + from * (type == 0x1405 ? 4 : 2), instanceCount: times)
        } else {
            encoder.drawPrimitives(type: look.mode, vertexStart: from, vertexCount: n, instanceCount: times)
        }
    }

    // One colour, or how far away everything is, over what "cut" leaves.
    private static let wiper = """
    #include <metal_stdlib>
    using namespace metal;
    struct Wipe { float4 colour; float depth; };
    vertex float4 corner(uint i [[vertex_id]], constant Wipe& w [[buffer(0)]]) { return float4(float2(float((i << 1) & 2), float(i & 2)) * 2.0 - 1.0, w.depth, 1.0); }
    fragment float4 paint(constant Wipe& w [[buffer(0)]]) { return w.colour; }
    """
    private func wipe(_ a: UnsafePointer<UInt32>) throws {
        guard let encoder, let into, !empty else { return }
        let target = try made(into.colour, lasting: false)
        let colour = upright ? Self.format : target?.pixelFormat ?? .invalid
        let deep = try upright ? nil : made(into.depth, lasting: false)
        let key = [Int(a[0] & 1), Int(colour.rawValue), target?.sampleCount ?? 1, deep == nil ? 0 : 1]
        if wipers[key] == nil {
            let library = try device.makeLibrary(source: Self.wiper, options: nil)
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = library.makeFunction(name: "corner")
            d.fragmentFunction = library.makeFunction(name: "paint")
            d.rasterSampleCount = max(1, target?.sampleCount ?? deep?.sampleCount ?? 1)
            d.colorAttachments[0].pixelFormat = colour
            d.colorAttachments[0].writeMask = a[0] & 1 == 1 ? .all : []
            d.depthAttachmentPixelFormat = deep == nil ? .invalid : .depth32Float
            wipers[key] = try device.makeRenderPipelineState(descriptor: d)
        }
        let write = [0x207, a[0] & 2 != 0 && deep != nil ? 1 : 0]
        if depths[write] == nil {
            let d = MTLDepthStencilDescriptor()
            d.depthCompareFunction = .always
            d.isDepthWriteEnabled = write[1] == 1
            depths[write] = device.makeDepthStencilState(descriptor: d)
        }
        encoder.setRenderPipelineState(wipers[key]!)
        encoder.setDepthStencilState(depths[write])
        encoder.setCullMode(.none)
        encoder.setDepthBias(0, slopeScale: 0, clamp: 0)
        encoder.setViewport(MTLViewport(originX: 0, originY: 0, width: Double(wide), height: Double(high), znear: 0, zfar: 1))
        var w = [Float](repeating: 0, count: 8)
        for i in 0 ..< 5 { w[i] = Float(bitPattern: a[1 + i]) }
        encoder.setVertexBytes(w, length: 32, index: 0)
        encoder.setFragmentBytes(w, length: 32, index: 0)
        encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        encoder.setViewport(view)
        loaded = nil
        values = nil
        laid = -1
    }

    // ---- for the page to look at: it waits
    private func glance(_ a: UnsafePointer<UInt32>) throws -> Data {
        let (id, x, y, w, h, wide) = (Int(a[0]), Int(a[1]), Int(a[2]), Int(a[3]), Int(a[4]), Int(a[5]))
        let size = w * h * wide
        var got: MTLBuffer?
        if size > 0 {
            var from: MTLTexture?
            var (level, layer) = (0, 0)
            if id == 0 { from = paper } else if let t = targets[id] {
                from = try made(t.colour, lasting: true)
                (level, layer) = (t.level, t.layer)
            }
            guard let from, let b = device.makeBuffer(length: size, options: .storageModeShared) else { throw FarError("ไม่มีภาพให้ดู") }
            try copies().copy(from: from, sourceSlice: layer, sourceLevel: level, sourceOrigin: MTLOrigin(x: x, y: y, z: 0), sourceSize: MTLSize(width: w, height: h, depth: 1),
                              to: b, destinationOffset: 0, destinationBytesPerRow: w * wide, destinationBytesPerImage: size)
            got = b
        }
        // everything before it, too
        _ = try work()
        let c = commit()
        c?.waitUntilCompleted()
        if let e = c?.error { throw e }
        guard let got else { return Data() }
        if id == 0 { // blue comes first on a screen, and nothing shines through
            let p = got.contents().assumingMemoryBound(to: UInt8.self)
            for i in stride(from: 0, to: size, by: 4) {
                (p[i], p[i + 2]) = (p[i + 2], p[i])
                p[i + 3] = 255
            }
        }
        return Data(bytes: got.contents(), count: size)
    }
}
