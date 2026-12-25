import QuickLook
import UIKit
import UniformTypeIdentifiers
import WebKit

/// One full-screen page, served from the files inside the app.
final class PageController: UIViewController {
    private static let home = URL(string: "zx6r://app/index.html")!
    private static let model = URL(string: "https://chitipat-web.github.io/3D/models/kawasaki-zx6r-2019.usdz")!
    private static let stage = UIColor(red: 0x06 / 255, green: 0x08 / 255, blue: 0x07 / 255, alpha: 1)

    private var web: WKWebView!
    private var saving: (file: FileHandle, at: URL)?
    private var shown: URL? // the model in the AR view
    private var quick: CADisplayLink?

    override func loadView() {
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
                quick: (on) => { ask('quick', on); },
                awake: (on) => { ask('awake', on); },
                save: (name, type) => ask('save', name),
                add: (piece) => ask('add', piece),
                end: (good) => ask('end', good),
                ar: () => ask('ar'),
                state: () => ask('state'),
                invite: (text) => { ask('invite', text); },
              };
            })();
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if DEBUG
        c.userContentController.addUserScript(WKUserScript(source: Trial.watch, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = Self.stage
        web.allowsLinkPreview = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never // the page knows about the notch
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.load(URLRequest(url: Self.home))
    }

    override var prefersStatusBarHidden: Bool { true }
    // a thumb on the throttle is near the edge: the first swipe there is the page's
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    // ---- a screen that can show 120 pictures a second does so only when asked.
    // The page draws them itself (src/beat.js); this keeps the screen going.
    private func keepQuick(_ on: Bool) {
        quick?.invalidate()
        quick = nil
        guard on else { return }
        let link = CADisplayLink(target: Beat(), selector: #selector(Beat.tick))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
        link.add(to: .main, forMode: .common)
        quick = link
    }

    private final class Beat: NSObject {
        @objc func tick() {}
    }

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
            keepQuick(yes)
            return (true, nil)
        case "save": return (start(text ?? "file"), nil)
        case "add": return (add(text ?? ""), nil)
        case "end": return (finish(yes), nil)
        case "ar": return (await showAR(), nil)
        case "state": // what holds the screen at 60
            return (["low": ProcessInfo.processInfo.isLowPowerModeEnabled, "heat": ProcessInfo.processInfo.thermalState.rawValue], nil)
        case "invite": // a few words to a friend
            share(text ?? "")
            return (true, nil)
        #if DEBUG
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
