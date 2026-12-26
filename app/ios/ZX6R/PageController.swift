import QuickLook
import UIKit
import UniformTypeIdentifiers
import WebKit

/// One full-screen page, served from the files inside the app.
final class PageController: UIViewController {
    private static let home = URL(string: "zx6r://app/index.html")!
    private static let model = URL(string: "https://chitipat-web.github.io/3D/models/kawasaki-zx6r-2019.usdz")!
    private static let stage = UIColor(red: 0x06 / 255, green: 0x08 / 255, blue: 0x07 / 255, alpha: 1)

    private var web: WKWebView?
    private var saving: (file: FileHandle, at: URL)?
    private var shown: URL? // the model in the AR view
    private let turns = Turns()
    private var trying = false // the page writes a race down for the trial
    private var doing = "กำลังเปิดหน้า" // and is at this
    #if DEBUG
    private var link: Link? // app/trial.js, part link
    #endif

    override func loadView() {
        view = UIView()
        view.backgroundColor = Self.stage
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        open(Self.home)
    }

    private func open(_ url: URL) {
        close()
        let web = page()
        web.frame = view.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(web)
        self.web = web
        web.load(URLRequest(url: url))
    }

    /// The page goes with its process, and with it all the memory it held.
    private func close() {
        guard let web else { return }
        turns.keep(false, in: web)
        web.navigationDelegate = nil
        web.configuration.userContentController.removeAllScriptMessageHandlers()
        web.removeFromSuperview()
        self.web = nil
    }

    private func page() -> WKWebView {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(PageFiles(), forURLScheme: "zx6r")
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.defaultWebpagePreferences.preferredContentMode = .mobile
        c.preferences.isTextInteractionEnabled = false // no glass for picking text over the throttle
        // what the page asks of the phone (src/app.js)
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "phone")
        var most = UIScreen.main.maximumFramesPerSecond // 120 on the Pro models
        #if DEBUG
        most = ProcessInfo.processInfo.environment["ZX6R_FAST"].flatMap(Int.init) ?? most
        #endif
        c.userContentController.addUserScript(WKUserScript(source: """
            window.ZX6RApp = (() => {
              const ask = (...what) => webkit.messageHandlers.phone.postMessage(what);
              return {
                fast: \(most),
                turns: true,
                quick: (on) => { ask('quick', on); },
                awake: (on) => { ask('awake', on); },
                save: (name, type) => ask('save', name),
                add: (piece) => ask('add', piece),
                end: (good) => ask('end', good),
                ar: () => ask('ar'),
                state: () => ask('state'),
                shown: () => ask('shown'),
                invite: (text) => { ask('invite', text); },
                metal: () => { ask('metal'); },
                play: (why) => ask('play', why),
                doing: (what) => { ask('doing', what); },
              };
            })();
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if DEBUG
        c.userContentController.addUserScript(WKUserScript(source: Trial.watch, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        let web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = Self.stage
        web.allowsLinkPreview = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never // the page knows about the notch
        return web
    }

    override var prefersStatusBarHidden: Bool { true }
    // a thumb on the throttle is near the edge: the first swipe there is the page's
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    // ---- files the page saves
    private func start(_ name: String) -> Bool {
        let plain = String(name.map { $0.isASCII && ($0.isLetter || $0.isNumber || "._-".contains($0)) ? $0 : "_" })
        let at = FileManager.default.temporaryDirectory.appendingPathComponent(plain)
        guard FileManager.default.createFile(atPath: at.path, contents: nil), let f = try? FileHandle(forWritingTo: at) else { return false }
        saving = (f, at)
        return true
    }

    private func add(_ piece: String) -> Bool {
        guard let saving, let data = Data(base64Encoded: piece) else { return false }
        return (try? saving.file.write(contentsOf: data)) != nil
    }

    /// iOS asks where a file goes: to the photos, to Files, or to someone.
    private func finish(_ good: Bool) -> String {
        guard let (file, at) = saving else { return "" }
        saving = nil
        guard good, (try? file.close()) != nil else {
            try? FileManager.default.removeItem(at: at)
            return ""
        }
        share(at)
        return "share"
    }

    private func share(_ what: Any) {
        let sheet = UIActivityViewController(activityItems: [what], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view // iPad
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 1, height: 1)
        present(sheet, animated: true)
    }

    // ---- a trial: the same race, drawn by the app itself (src/metal-trial.js)
    private func trial() {
        var many = ""
        #if DEBUG
        many = ProcessInfo.processInfo.environment["ZX6R_PICTURES"] ?? ""
        #endif
        // The game takes up most of what iOS allows one page. So the trial gets a page
        // of its own, some moments after the one before has gone.
        trying = true
        doing = "กำลังเปิดหน้า"
        Task {
            try? await Task.sleep(nanoseconds: 300_000_000) // its last question is answered
            close()
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            open(URL(string: "zx6r://app/index.html?record=" + many)!)
        }
    }

    /// Which phone, for a picture of the message to tell.
    private static var phone: String {
        var name = utsname()
        uname(&name)
        let model = withUnsafeBytes(of: &name.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
        let room = Double(ProcessInfo.processInfo.physicalMemory) / 1_073_741_824
        return "\(model) · \(Int(room.rounded(.up))) GB · iOS \(UIDevice.current.systemVersion)"
    }

    /// The page has written it all down. It makes room for the trial, and comes back afterwards.
    private func play(_ why: String?) -> Bool {
        let taken = saving
        saving = nil
        trying = false
        try? taken?.file.close()
        guard why == nil, let at = taken?.at else {
            if let at = taken?.at { try? FileManager.default.removeItem(at: at) }
            #if DEBUG
            print("BAD ride: \(why ?? "no file")")
            #endif
            let sorry = UIAlertController(title: "ทดลองไม่สำเร็จ", message: "\(why ?? "ไม่มีไฟล์")\nหยุดตอน: \(doing)\n\(Self.phone)", preferredStyle: .alert)
            sorry.addAction(UIAlertAction(title: "ลองอีกครั้ง", style: .default) { [weak self] _ in self?.trial() })
            sorry.addAction(UIAlertAction(title: "กลับไปที่เกม", style: .cancel) { [weak self] _ in self?.open(Self.home) })
            present(sorry, animated: true)
            return false
        }
        UIApplication.shared.isIdleTimerDisabled = true
        Task {
            try? await Task.sleep(nanoseconds: 300_000_000) // its last question is answered
            close()
            try? await Task.sleep(nanoseconds: 500_000_000)
            present(RideController(at) { [weak self] in
                UIApplication.shared.isIdleTimerDisabled = false
                try? FileManager.default.removeItem(at: at)
                self?.open(Self.home)
            }, animated: false)
        }
        return true
    }

    // ---- the bike in the room, in Apple's own AR view
    private func showAR() async -> Bool {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        let at = caches.appendingPathComponent("kawasaki-zx6r-2019.usdz")
        if !FileManager.default.fileExists(atPath: at.path) {
            guard let (tmp, answer) = try? await URLSession.shared.download(from: Self.model),
                  (answer as? HTTPURLResponse)?.statusCode == 200,
                  (try? FileManager.default.moveItem(at: tmp, to: at)) != nil else { return false }
        }
        shown = at
        let q = QLPreviewController()
        q.dataSource = self
        present(q, animated: true)
        return true
    }
}

extension PageController: WKScriptMessageHandlerWithReply {
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, let a = message.body as? [Any], let what = a.first as? String else { return (nil, "?") }
        let text = a.count > 1 ? a[1] as? String : nil
        let yes = a.count > 1 ? a[1] as? Bool ?? false : false
        switch what {
        case "awake":
            UIApplication.shared.isIdleTimerDisabled = yes
            return (true, nil)
        case "quick":
            if let web { turns.keep(yes, in: web) }
            return (true, nil)
        case "shown": return (turns.count(), nil)
        case "save": return (start(text ?? "file"), nil)
        case "add": return (add(text ?? ""), nil)
        case "end": return (finish(yes), nil)
        case "ar": return (await showAR(), nil)
        case "state": // what holds the screen at 60
            return (["low": ProcessInfo.processInfo.isLowPowerModeEnabled, "heat": ProcessInfo.processInfo.thermalState.rawValue], nil)
        case "metal":
            trial()
            return (true, nil)
        case "play": return (play(text), nil)
        case "doing":
            doing = text ?? ""
            return (true, nil)
        case "invite": // a few words to a friend
            share(text ?? "")
            return (true, nil)
        #if DEBUG
        case "link": // gives the first eight bytes back, and when they came
            let link = Link { data in
                var now = Date().timeIntervalSince1970 * 1000
                return data.prefix(8) + Data(bytes: &now, count: 8)
            }
            self.link = link
            return (await link.start(), nil)
        case "words": return ([Date().timeIntervalSince1970 * 1000, Double(text?.utf16.count ?? 0)], nil)
        case "log":
            print("PAGE", text ?? "")
            fflush(stdout)
            return (true, nil)
        #endif
        default: return (nil, "?")
        }
    }
}

extension PageController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, url.scheme != "zx6r" else { return .allow }
        if url.scheme == "https", action.navigationType == .linkActivated { _ = await UIApplication.shared.open(url) }
        return url.scheme == "about" || url.scheme == "blob" ? .allow : .cancel
    }

    /// Out of memory, mostly while in the background.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        #if DEBUG
        print("PAGE ended by the system")
        #endif
        guard webView === web else { return }
        if trying { // writing it down took too much
            _ = play("iOS ปิดหน้านี้กลางทาง มักเป็นเพราะหน่วยความจำไม่พอ")
            return
        }
        webView.load(URLRequest(url: Self.home))
    }

    #if DEBUG
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let js = ProcessInfo.processInfo.environment["ZX6R_TRIAL"] {
            webView.callAsyncJavaScript(js + "\nreturn 1", arguments: [:], in: nil, in: .page) { print("PAGE trial ended", $0); fflush(stdout) }
        }
    }
    #endif
}

/// 120 pictures a second (src/beat.js). A screen that can show them does so only
/// when asked; and the page is called only 60 times, but draws two pictures then,
/// one above the other in a canvas twice as tall as the screen. The upper one is
/// what is seen of it. The lower one is moved up here, at the next beat of the screen.
@MainActor
final class Turns: NSObject {
    private weak var view: UIView?
    private var link: CADisplayLink?
    private var canvas: CALayer?
    private var watch: NSKeyValueObservation?
    private var home = CATransform3DIdentity // where WebKit has put it
    private var raised = CATransform3DIdentity // and with its lower half up there
    private var last: CFTimeInterval = 0 // when the canvas last changed
    private var every: CFTimeInterval = 1.0 / 60 // and how often it does
    private var tick: CFTimeInterval = 1.0 / 120 // from one beat of the screen to the next
    private var left = 0 // beats until the lower one is due; 0: nothing is
    private var beats = 0
    private var since = CACurrentMediaTime()
    private var seen = (beats: 0, upper: 0, lower: 0, lost: 0)

    func keep(_ on: Bool, in view: UIView) {
        self.view = view
        link?.invalidate()
        link = nil
        guard on else { return forget() }
        let link = CADisplayLink(target: self, selector: #selector(beat))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
        link.add(to: .main, forMode: .common)
        self.link = link
        _ = count()
    }

    /// Since it was last asked for: seconds, beats of the screen, upper and lower
    /// pictures, and the lower ones that came too late to be seen.
    func count() -> [Double] {
        let now = CACurrentMediaTime()
        defer {
            since = now
            seen = (0, 0, 0, 0)
        }
        return [now - since, Double(seen.beats), Double(seen.upper), Double(seen.lower), Double(seen.lost)]
    }

    @objc private func beat(_ link: CADisplayLink) {
        beats += 1
        seen.beats += 1
        tick = max(0.004, link.targetTimestamp - link.timestamp)
        if canvas?.superlayer == nil {
            forget()
            if beats % 12 == 0, let root = view?.layer, let found = find(root) { follow(found) }
        }
        guard left > 0 else { return }
        left -= 1
        guard left == 0, let canvas, tall(canvas) else { return }
        put(raised)
        seen.lower += 1
    }

    // the only layer that is twice as tall as the page
    private func tall(_ layer: CALayer) -> Bool {
        guard let size = view?.bounds.size, size.height > 0 else { return false }
        return abs(layer.bounds.height - size.height * 2) < 2 && abs(layer.bounds.width - size.width) < 2
    }

    private func find(_ layer: CALayer) -> CALayer? {
        if layer.contents != nil, tall(layer) { return layer }
        for l in layer.sublayers ?? [] { if let found = find(l) { return found } }
        return nil
    }

    // Up means up on the screen, whichever way the layers in between count.
    private func follow(_ layer: CALayer) {
        guard let root = view?.layer, let size = view?.bounds.size else { return }
        let place = { layer.convert(layer.bounds, to: root) }
        guard abs(place().minY) < 2 else { return }
        canvas = layer
        home = layer.transform
        for by in [-size.height, size.height] {
            raised = CATransform3DConcat(home, CATransform3DMakeTranslation(0, by, 0))
            put(raised)
            let there = abs(place().minY + size.height) < 2
            put(home)
            if there { break }
            raised = home // then it stays with the upper ones
        }
        #if DEBUG
        print("PAIR", layer.bounds.size, "raised by", raised.m42 - home.m42, "scale", home.m22, "flipped", layer.isGeometryFlipped, layer.contentsAreFlipped())
        #endif
        watch = layer.observe(\.contents) { [weak self] _, _ in MainActor.assumeIsolated { self?.came() } }
    }

    private func forget() {
        watch = nil
        if canvas != nil { put(home) }
        canvas = nil
        left = 0
    }

    // Two new pictures. The upper one has to be seen together with them.
    private func came() {
        put(home)
        guard let canvas, tall(canvas), !CATransform3DEqualToTransform(home, raised) else { return left = 0 }
        let now = CACurrentMediaTime()
        if left > 0 { seen.lost += 1 }
        seen.upper += 1
        if now - last < 0.1 { every += (now - last - every) * 0.1 }
        last = now
        // half way to the next two: at the next beat when all is well
        left = max(1, Int((every / 2 / tick).rounded()))
    }

    private func put(_ place: CATransform3D) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        canvas?.transform = place
        CATransaction.commit()
    }
}

extension PageController: QLPreviewControllerDataSource {
    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { shown! as NSURL }
}

/// zx6r://app/… is the folder "page" inside the app.
final class PageFiles: NSObject, WKURLSchemeHandler {
    private let folder = Bundle.main.resourceURL!.appendingPathComponent("page").standardizedFileURL
    private let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "woff2": "font/woff2"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        #if DEBUG
        if url.path == "/take" { // app/trial.js, part link
            let now = Date().timeIntervalSince1970 * 1000
            let got = task.request.httpBody?.count ?? -1
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"])!)
            task.didReceive(Data("[\(now), \(got), \(task.request.httpBodyStream == nil ? 0 : 1)]".utf8))
            return task.didFinish()
        }
        #endif
        let file = folder.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(folder.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!)
            return task.didFinish()
        }
        let type = types[file.pathExtension] ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": type.hasPrefix("text/") ? type + "; charset=utf-8" : type,
            "Content-Length": String(data.count),
        ])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

#if DEBUG
/// For app/ios/trial.sh: what the page says goes to the terminal.
enum Trial {
    static let watch = (ProcessInfo.processInfo.environment["ZX6R_FIRST"] ?? "") + "\n" + """
        for (const k of ['log', 'info', 'warn', 'error']) { const f = console[k]; console[k] = (...a) => { f.apply(console, a); webkit.messageHandlers.phone.postMessage(['log', k + ' ' + a.map((x) => x?.stack || String(x)).join(' ')]); }; }
        addEventListener('error', (e) => console.error('uncaught', e.message, e.filename, e.lineno));
        addEventListener('unhandledrejection', (e) => console.error('unhandled', e.reason));
        """
}
#endif
