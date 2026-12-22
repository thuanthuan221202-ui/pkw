import UIKit
import WebKit

@main
final class MobileApp: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey:Any]?) -> Bool {
        let host = UIWindow(frame: UIScreen.main.bounds)
        host.rootViewController = MobileGame()
        host.makeKeyAndVisible()
        window = host
        return true
    }
}

// Only the fixed data pack in this application's own Documents is readable.
// There is no network listener, general file access or JavaScript evaluation bridge.
final class MobileFiles: NSObject, WKScriptMessageHandlerWithReply {
    private let dir = FileManager.default.urls(for:.applicationSupportDirectory, in:.userDomainMask)[0]
    private let docs = FileManager.default.urls(for:.documentDirectory, in:.userDomainMask)[0]
    private let queue = DispatchQueue(label:"local.games.records")
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.name == "offline",
              let obj = message.body as? [String:Any], let op = obj["op"] as? String else {
            replyHandler(nil,"Invalid request"); return
        }
        queue.async { [self] in
            do {
                let profile = dir.appendingPathComponent("offline-151-v1.json")
                let pack = docs.appendingPathComponent("LongHuyet151.pkw")
                let result: Any
                switch op {
                case "size":
                    result = (try? pack.resourceValues(forKeys:[.fileSizeKey]).fileSize) ?? 0
                case "read":
                    guard let offset = obj["offset"] as? Int, offset >= 0,
                          let length = obj["length"] as? Int, (1...2097152).contains(length) else {
                        throw CocoaError(.fileReadCorruptFile)
                    }
                    let handle = try FileHandle(forReadingFrom:pack)
                    defer { try? handle.close() }
                    try handle.seek(toOffset:UInt64(offset))
                    guard let data = try handle.read(upToCount:length), data.count == length else {
                        throw CocoaError(.fileReadCorruptFile)
                    }
                    result = data.base64EncodedString()
                case "load":
                    if FileManager.default.fileExists(atPath:profile.path) {
                        result = try String(contentsOf:profile, encoding:.utf8)
                    } else { result = "" }
                case "save":
                    guard let raw = obj["text"] as? String, raw.utf8.count <= 2097152,
                          let data = raw.data(using:.utf8),
                          let record = try JSONSerialization.jsonObject(with:data) as? [String:Any],
                          record["version"] as? Int == 151 else { throw CocoaError(.fileWriteUnknown) }
                    try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
                    try data.write(to:profile,options:.atomic)
                    result = true
                default: throw CocoaError(.fileReadNoPermission)
                }
                DispatchQueue.main.async { replyHandler(result,nil) }
            } catch {
                DispatchQueue.main.async { replyHandler(nil,"Local data unavailable") }
            }
        }
    }
}
final class MobileGame: UIViewController, WKNavigationDelegate {
    private let files = MobileFiles()
    override var prefersStatusBarHidden: Bool { true }
    override func loadView() {
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .nonPersistent()
        conf.userContentController.addScriptMessageHandler(files, contentWorld:.page, name:"offline")
        let web = WKWebView(frame:.zero,configuration:conf)
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = .black
        view = web
        guard let page = Bundle.main.url(forResource:"LongHuyet",withExtension:"html") else { return }
        web.loadFileURL(page,allowingReadAccessTo:page)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let page = Bundle.main.url(forResource:"LongHuyet",withExtension:"html")
        decisionHandler(action.request.url?.isFileURL == true && action.request.url?.standardizedFileURL == page?.standardizedFileURL ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadView() }
}
