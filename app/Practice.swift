import UIKit
import WebKit

@main
final class Practice: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let host = UIWindow(frame: UIScreen.main.bounds)
        host.rootViewController = DuelController()
        host.makeKeyAndVisible()
        window = host
        return true
    }
}

// Only versioned practice data is persisted. No access to the PC profile.
final class PracticeStore: NSObject, WKScriptMessageHandlerWithReply {
    private let url: URL
    init(directory: URL) {
        url = directory.appendingPathComponent("duel-v1.json")
    }
    func initialScript() -> String {
        do {
            if !FileManager.default.fileExists(atPath: url.path) { return "window.initialDuel = null;" }
            let data = try Data(contentsOf: url)
            guard data.count <= 32768, let text = String(data: data, encoding: .utf8), !text.isEmpty
                else { return "window.initialDuel = '!';" }
            let encoded = try JSONEncoder().encode(text)
            return "window.initialDuel = " + String(decoding: encoded, as: UTF8.self) + ";"
        } catch { return "window.initialDuel = '!';" }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.name == "practice",
              let json = message.body as? String, json.utf8.count <= 32768,
              let data = json.data(using: .utf8),
              let fields = try? JSONSerialization.jsonObject(with: data) as? [String:Any],
              fields["v"] as? Int == 1 else {
            replyHandler(nil,"Invalid data")
            return
        }
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(),
                                                   withIntermediateDirectories: true)
            try data.write(to: url, options: .atomic)
            replyHandler(true,nil)
        } catch { replyHandler(nil,"Write failed") }
    }
}

final class DuelController: UIViewController, WKNavigationDelegate {
    override func loadView() {
        let storage = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let store = PracticeStore(directory: storage)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let scripts = config.userContentController
        scripts.addScriptMessageHandler(store, contentWorld: .page, name: "practice")
        scripts.addUserScript(WKUserScript(source:store.initialScript(),injectionTime:.atDocumentStart,forMainFrameOnly:true))
        let web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = .black
        view = web
        guard let file = Bundle.main.url(forResource:"LongHuyet",withExtension:"html") else {
            let message = UILabel()
            message.text = "Thiếu LongHuyet.html"
            message.textAlignment = .center
            view = message
            return
        }
        web.loadFileURL(file,allowingReadAccessTo:file)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let localPage = Bundle.main.url(forResource:"LongHuyet",withExtension:"html")
        decisionHandler(action.request.url?.isFileURL == true &&
                        action.request.url?.standardizedFileURL == localPage?.standardizedFileURL ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadView() }

    #if targetEnvironment(simulator)
    // Only CI launches the simulator with this flag. Each launch plays one
    // valid turn using the same controls as a tap and posts to the native store.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard ProcessInfo.processInfo.arguments.contains("--practice-smoke") else { return }
        webView.evaluateJavaScript("""
            (function(){
              if (document.querySelectorAll('.gem').length !== 64) throw Error('grid');
              document.getElementById('hint').click();
              const pair = [...document.querySelectorAll('.suggest')];
              if (pair.length !== 2) throw Error('hint');
              pair.forEach(cell => cell.click());
            })()
        """) { _, error in
            if let error = error { print("Practice smoke test failed", error) }
        }
    }
    #endif
}
