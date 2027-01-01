#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

static UIWindow *activeWindow(void) {
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if (![scene isKindOfClass:UIWindowScene.class] || scene.activationState!=UISceneActivationStateForegroundActive) continue;
        for (UIWindow *window in ((UIWindowScene *)scene).windows)
            if(window.isKeyWindow)return window;
    }
    return nil;
}

static int chooseSweeps(int maximum) {
    if (maximum<1 || NSThread.isMainThread)return 0;
    dispatch_semaphore_t wait=dispatch_semaphore_create(0);
    __block int selected=0;
    __block UIAlertController *dialog=nil;
    dispatch_async(dispatch_get_main_queue(),^{
        UIViewController *root=activeWindow().rootViewController;
        if (!root || root.presentedViewController){dispatch_semaphore_signal(wait);return;}
        NSString *help=[NSString stringWithFormat:@"Bạn còn tối đa %d lượt. Nhập số lượt muốn quét.",maximum];
        dialog=[UIAlertController alertControllerWithTitle:@"Càn quét nhanh" message:help preferredStyle:UIAlertControllerStyleAlert];
        [dialog addTextFieldWithConfigurationHandler:^(UITextField *t){t.keyboardType=UIKeyboardTypeNumberPad;t.placeholder=@"1";}];
        [dialog addAction:[UIAlertAction actionWithTitle:@"Hủy" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){
            dialog=nil;
            dispatch_semaphore_signal(wait);
        }]];
        [dialog addAction:[UIAlertAction actionWithTitle:@"Quét" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
            NSString *s=dialog.textFields.firstObject.text;
            if(!s.length)s=@"1";
            if(s.length<=5 && [s rangeOfCharacterFromSet:[NSCharacterSet characterSetWithCharactersInString:@"0123456789"].invertedSet].location==NSNotFound && s.integerValue>0 && s.integerValue<=maximum) selected=s.intValue;
            dialog=nil;
            dispatch_semaphore_signal(wait);
        }]];
        [root presentViewController:dialog animated:YES completion:nil];
    });
    if(dispatch_semaphore_wait(wait,dispatch_time(DISPATCH_TIME_NOW,60*NSEC_PER_SEC))){
        dispatch_async(dispatch_get_main_queue(),^{[dialog dismissViewControllerAnimated:YES completion:nil];dialog=nil;});
        return 0;
    }
    return selected;
}

@interface PKLocalPanel : UIViewController <WKScriptMessageHandlerWithReply,WKUIDelegate>
@property(nonatomic,strong) WKWebView *web;
@end
@implementation PKLocalPanel
- (void)viewDidLoad {
    [super viewDidLoad];
    self.title=@"Quản trị · Offline 1.51";
    self.navigationItem.rightBarButtonItem=[[UIBarButtonItem alloc] initWithTitle:@"Về game" style:UIBarButtonItemStyleDone target:self action:@selector(closePanel)];
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
    [config.userContentController addScriptMessageHandlerWithReply:self contentWorld:WKContentWorld.pageWorld name:@"localPanel"];
    self.web=[[WKWebView alloc] initWithFrame:self.view.bounds configuration:config];
    self.web.autoresizingMask=UIViewAutoresizingFlexibleWidth|UIViewAutoresizingFlexibleHeight;
    self.web.UIDelegate=self;
    [self.view addSubview:self.web];
    NSURL *url=[NSBundle.mainBundle URLForResource:@"Panel" withExtension:@"html"];
    NSString *html=[NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:nil];
    if (html)[self.web loadHTMLString:html baseURL:nil]; else note(@"Missing local panel");
}
- (void)closePanel {
    [self.web.configuration.userContentController removeScriptMessageHandlerForName:@"localPanel" contentWorld:WKContentWorld.pageWorld];
    [self dismissViewControllerAnimated:YES completion:nil];
}
- (void)webView:(WKWebView *)view runJavaScriptConfirmPanelWithMessage:(NSString *)message initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(BOOL))completion {
    UIAlertController *alert=[UIAlertController alertControllerWithTitle:@"Xác nhận" message:message preferredStyle:UIAlertControllerStyleAlert];
    [alert addAction:[UIAlertAction actionWithTitle:@"Hủy" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){completion(NO);}]];
    [alert addAction:[UIAlertAction actionWithTitle:@"Đồng ý" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){completion(YES);}]];
    [self presentViewController:alert animated:YES completion:nil];
}
- (void)userContentController:(WKUserContentController *)u didReceiveScriptMessage:(WKScriptMessage *)msg replyHandler:(void (^)(id, NSString *))reply {
    NSString *page=msg.frameInfo.request.URL.absoluteString;
    if(!msg.frameInfo.isMainFrame || msg.webView!=self.web || ![msg.body isKindOfClass:NSDictionary.class] ||
       (page.length && ![page isEqualToString:@"about:blank"])){
        reply(nil,@"Trang không hợp lệ");return;
    }
    NSDictionary *request=msg.body;
    BOOL change = [request[@"method"] isEqual:@"POST"] &&
        [@[@"/api/profiles/create", @"/api/profiles/switch", @"/api/pet", @"/api/unlock-all-pets"] containsObject:request[@"url"]];
    if(inTransition){ reply(nil,@"Đang chuyển hồ sơ"); return; }
    if(change)inTransition=YES;
    // Serialize transition, ParseData, scene request and commit with socket processing.
    dispatch_async(change ? dispatch_get_main_queue() : dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
        NSDictionary *answer=panelCall(request);
        NSDictionary *val = ([answer isKindOfClass:NSDictionary.class] && [answer[@"value"] isKindOfClass:NSDictionary.class]) ? answer[@"value"] : nil;
        BOOL shouldReload = change && [val[@"ok"] boolValue];
        NSDictionary *liveSync = [val[@"liveSync"] isKindOfClass:NSDictionary.class] ? val[@"liveSync"] : nil;
        dispatch_async(dispatch_get_main_queue(),^{
            if (liveSync && !shouldReload) {
                applyLiveSyncToUnity(gUnityFramework, liveSync);
            }
            reply(answer,answer?nil:@"Không thể đọc hoặc lưu dữ liệu. Hãy mở lại trò chơi.");
            if(shouldReload){
                [self closePanel];
                dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC),dispatch_get_main_queue(),^{ inTransition=NO; });
            }else if(change)inTransition=NO;





        });
    });
}
@end
@interface PKPanelOpener : NSObject
@end
@implementation PKPanelOpener
- (void)show:(UILongPressGestureRecognizer *)gr {
    if(gr.state!=UIGestureRecognizerStateBegan)return;
    UIViewController *root=activeWindow().rootViewController;
    if(!root || root.presentedViewController)return;
    UINavigationController *nav=[[UINavigationController alloc] initWithRootViewController:[PKLocalPanel new]];
    nav.modalPresentationStyle=UIModalPresentationFullScreen;
    nav.overrideUserInterfaceStyle=UIUserInterfaceStyleDark;
    [root presentViewController:nav animated:YES completion:nil];
}
@end
static void installPanel(void) {
    static PKPanelOpener *opener;
    static __weak UIWindow *registered;
    UIWindow *w=activeWindow();
    if(!w || w==registered)return;
    if(!opener)opener=[PKPanelOpener new];
    UILongPressGestureRecognizer *g=[[UILongPressGestureRecognizer alloc] initWithTarget:opener action:@selector(show:)];
    g.numberOfTouchesRequired=2;g.minimumPressDuration=1.25;g.allowableMovement=26;g.cancelsTouchesInView=NO;
    [w addGestureRecognizer:g];registered=w;note(@"Local admin ready");
}
