#if __has_include(<UIKit/UIKit.h>)
#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>
#import <AuthenticationServices/AuthenticationServices.h>
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>
#import <JavaScriptCore/JavaScriptCore.h>
#else
#import "Interfaces.h"
#endif
#import "NoticeSwipe.h"
static NSString *const endpoint=@"https://getwatchpath.com/account.html?phone=9";
static NSString *versionLine(void) {
 NSBundle *bundle=[NSBundle mainBundle];
 return [NSString stringWithFormat:@"WatchPath %@ (build %@)\n",[bundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"],[bundle objectForInfoDictionaryKey:@"CFBundleVersion"]];
}
static NSString *const storage=@"watchpath.v2.personal";
static CGRect box(double x,double y,double w,double h){return (CGRect){{x,y},{w,h}};}
static unsigned themeAccent=0xc1fa65;
static UIColor *rgb(unsigned n){if(n==0xc1fa65)n=themeAccent;return [UIColor colorWithRed:(n>>16)/255.0 green:((n>>8)&255)/255.0 blue:(n&255)/255.0 alpha:1];}
static NSString *readFile(NSString *n,NSString *type){
 NSString *path=[[NSBundle mainBundle] pathForResource:n ofType:type]; return path?[NSString stringWithContentsOfFile:path encoding:4 error:0]:0;
}
#import "Downloads.h"
@interface WPPlayer : UIViewController <WKScriptMessageHandler,WKNavigationDelegate>
@property(nonatomic,strong) WPDownloadHook *downloads;
@property(nonatomic) BOOL opened;
@property(nonatomic,copy) NSString *payload;
@property(nonatomic,copy) void (^finished)(id);
@property(nonatomic,strong) WKWebView *player;
@end
@implementation WPPlayer
- (void)viewDidLoad {
 [super viewDidLoad];
 self.view.backgroundColor=rgb(0x090b10);
 WKWebViewConfiguration *config=[WKWebViewConfiguration new];
 config.allowsInlineMediaPlayback=YES;
 config.allowsPictureInPictureMediaPlayback=YES;
 config.mediaTypesRequiringUserActionForPlayback=WKAudiovisualMediaTypeNone;
 [config.userContentController addScriptMessageHandler:self name:@"finished"];
 self.player=[[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
 self.player.navigationDelegate=self;
 self.player.UIDelegate=self.downloads;
 self.player.opaque=NO;
 self.player.backgroundColor=self.view.backgroundColor;
 self.player.translatesAutoresizingMaskIntoConstraints=NO;
 [self.view addSubview:self.player];
 UIButton *close=[UIButton buttonWithType:UIButtonTypeSystem];
 [close setTitle:@"‹  Back to WatchPath" forState:UIControlStateNormal];
 close.tintColor=rgb(0xc1fa65);
 close.translatesAutoresizingMaskIntoConstraints=NO;
 [close addTarget:self action:@selector(exitPlayer) forControlEvents:UIControlEventTouchUpInside];
 [self.view addSubview:close];
 UILayoutGuide *safe=self.view.safeAreaLayoutGuide;
 [NSLayoutConstraint activateConstraints:@[
  [close.topAnchor constraintEqualToAnchor:safe.topAnchor],
  [close.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor constant:16],
  [close.heightAnchor constraintEqualToConstant:44],
  [self.player.topAnchor constraintEqualToAnchor:close.bottomAnchor],
  [self.player.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor],
  [self.player.trailingAnchor constraintEqualToAnchor:safe.trailingAnchor],
  [self.player.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor]
 ]];
 NSString *json=[self.payload stringByReplacingOccurrencesOfString:@"<" withString:@"\\u003c"];
 NSString *html=[[readFile(@"Player",@"html") stringByReplacingOccurrencesOfString:@"__CONTROLS__" withString:readFile(@"Controls",@"js")] stringByReplacingOccurrencesOfString:@"__PAYLOAD__" withString:json];
 [self.player loadHTMLString:html baseURL:[NSURL URLWithString:@"https://getwatchpath.com/"]];
}
- (void)webView:(WKWebView*)web decidePolicyForNavigationAction:(WKNavigationAction*)action decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
 if([self.downloads handle:action web:web]){decision(WKNavigationActionPolicyCancel);return;}
 NSURL *u=action.request.URL;
 BOOL top=action.targetFrame.mainFrame;
 BOOL initial=!self.opened;
 BOOL allowed=top?(initial&&([u.absoluteString isEqualToString:@"https://getwatchpath.com/"]||[u.absoluteString isEqualToString:@"about:blank"])):
  (action.targetFrame && ([u.scheme isEqualToString:@"https"]||[u.scheme isEqualToString:@"about"]||[u.scheme isEqualToString:@"blob"]));
 if(top&&allowed)self.opened=YES;
 decision(allowed?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (void)userContentController:(WKUserContentController*)c didReceiveScriptMessage:(WKScriptMessage*)m {
 if(m.webView==self.player&&m.frameInfo.mainFrame&&self.finished)self.finished(m.body);
}
- (void)exitPlayer {[self exitThen:nil];}
- (void)exitThen:(void (^)(void))after {
 if(self.finished)self.finished(@{@"flush":@YES,@"exit":@YES});
 [self.player.configuration.userContentController removeScriptMessageHandlerForName:@"finished"];
 [self.player stopLoading];[self.player removeFromSuperview];self.player=nil;
 [self dismissViewControllerAnimated:YES completion:after];
}
@end

// Profile and playback messages are validated in catalogWrite before reaching native storage.
@interface WPCatalog : UIViewController <WKScriptMessageHandler,WKNavigationDelegate>
@property(nonatomic,strong) WPDownloadHook *downloads;
@property(nonatomic,strong) WKWebView *web;
@property(nonatomic,copy) NSString *initial;
@property(nonatomic,strong) UITextView *offlineView;
@property(nonatomic,strong) UIButton *retryButton;
@property(nonatomic,strong) UIActivityIndicatorView *loadingIndicator;
@property(nonatomic,copy) void (^leave)(void);
@property(nonatomic,copy) void (^playbackLayout)(BOOL);
@property(nonatomic,copy) NSString *kind;
@property(nonatomic,assign) BOOL startedWithTitles;
@property(nonatomic,assign) BOOL catalogReady;
@property(nonatomic,assign) NSInteger requestNumber;
@property(nonatomic,copy) void (^privateRequest)(NSNumber *,NSDictionary *);
@property(nonatomic,copy) void (^openPath)(NSString *);
@property(nonatomic,copy) void (^store)(NSString *,NSString *);
@end
@implementation WPCatalog
- (void)viewDidLoad {
 [super viewDidLoad];
 self.view.backgroundColor=rgb(0x0c0e12);
 WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];
 cfg.allowsInlineMediaPlayback=YES;
 cfg.allowsPictureInPictureMediaPlayback=YES;
 cfg.mediaTypesRequiringUserActionForPlayback=WKAudiovisualMediaTypeNone;
 cfg.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
 [cfg.userContentController addScriptMessageHandler:self name:@"catalog"];
 // The hosted catalog sets sandbox before inserting its player. The native
 // navigation delegate still rejects all new windows except the download sheet.
 NSString *popup=@"(()=>{if(location.origin!=='https://getwatchpath.com'||!location.pathname.startsWith('/catalog/'))return;const p=HTMLIFrameElement.prototype,attr=p.setAttribute;p.setAttribute=function(k,v){if(k==='sandbox'&&v==='allow-scripts allow-same-origin allow-presentation'&&this.allowFullscreen&&this.referrerPolicy==='strict-origin')v+=' allow-popups';return attr.call(this,k,v)}})()";
 [cfg.userContentController addUserScript:[[WKUserScript alloc] initWithSource:popup injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
 [cfg.userContentController addUserScript:[[WKUserScript alloc] initWithSource:readFile(@"CatalogShell",@"js") injectionTime:WKUserScriptInjectionTimeAtDocumentEnd forMainFrameOnly:YES]];
 self.web=[[WKWebView alloc] initWithFrame:self.view.bounds configuration:cfg];
 self.web.autoresizingMask=UIViewAutoresizingFlexibleWidth|UIViewAutoresizingFlexibleHeight;
 self.web.navigationDelegate=self;
 self.web.UIDelegate=self.downloads;
 self.web.opaque=NO;
 self.web.scrollView.contentInsetAdjustmentBehavior=UIScrollViewContentInsetAdjustmentNever;
 UIRefreshControl *refresh=[UIRefreshControl new];
 refresh.tintColor=rgb(0xc1fa65);
 [refresh addTarget:self action:@selector(loadCatalog) forControlEvents:UIControlEventValueChanged];
 self.web.scrollView.refreshControl=refresh;
 [self.view addSubview:self.web];
 self.loadingIndicator=[[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleLarge];
 self.loadingIndicator.color=rgb(0xc1fa65);
 [self.view addSubview:self.loadingIndicator];
 [self loadCatalog];
}
- (void)viewDidLayoutSubviews {
 [super viewDidLayoutSubviews];
 CGRect bounds=self.view.bounds;
 self.loadingIndicator.center=CGPointMake(CGRectGetMidX(bounds),CGRectGetMidY(bounds));
 self.retryButton.frame=box(16,12,CGRectGetWidth(bounds)-32,46);
}
- (void)showOffline {
 if(self.catalogReady||self.offlineView)return;
 [self.loadingIndicator stopAnimating];[self.web.scrollView.refreshControl endRefreshing];
 if(self.playbackLayout)self.playbackLayout(NO);
 NSDictionary *state=[NSJSONSerialization JSONObjectWithData:[self.initial dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
 NSString *info=state[@"offline"];
 if(!info.length)info=@"Your saved titles and watch paths are available in My Library. Open a saved title to read its downloaded guide.";
 UITextView *view=[[UITextView alloc] initWithFrame:self.view.bounds];
 view.autoresizingMask=UIViewAutoresizingFlexibleWidth|UIViewAutoresizingFlexibleHeight;
 view.textContainerInset=UIEdgeInsetsMake(76,18,24,18);
 view.backgroundColor=rgb(0x0c0e12);view.textColor=UIColor.whiteColor;
 view.font=[UIFont preferredFontForTextStyle:UIFontTextStyleBody];view.adjustsFontForContentSizeCategory=YES;
 view.editable=NO;view.text=[info stringByAppendingString:@"\n\nReconnect for live listings and playback."];
 self.offlineView=view;[self.view addSubview:view];
 self.retryButton=[UIButton buttonWithType:UIButtonTypeSystem];
 self.retryButton.backgroundColor=rgb(0x202530);self.retryButton.layer.cornerRadius=12;
 [self.retryButton setTitle:@"Retry connection" forState:UIControlStateNormal];
 [self.retryButton addTarget:self action:@selector(loadCatalog) forControlEvents:UIControlEventTouchUpInside];
 [self.view addSubview:self.retryButton];[self.view setNeedsLayout];
}
- (void)loadCatalog {
 if(self.playbackLayout)self.playbackLayout(NO);
 [self.offlineView removeFromSuperview];self.offlineView=nil;
 [self.retryButton removeFromSuperview];self.retryButton=nil;
 self.catalogReady=NO;self.web.alpha=0;[self.loadingIndicator startAnimating];
 self.startedWithTitles=[@[@"movie",@"tv",@"anime"] containsObject:self.kind];
 NSInteger serial=++self.requestNumber;
 __weak WPCatalog *weakSelf=self;
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,10*NSEC_PER_SEC),dispatch_get_main_queue(),^{
  WPCatalog *vc=weakSelf;
  if(vc&&serial==vc.requestNumber&&!vc.catalogReady&&vc.view.window)[vc showOffline];
 });
 [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"https://getwatchpath.com/catalog/?v=3490"] cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:25]];
}
- (void)closeCatalog {
 if(self.leave)self.leave();
}
- (void)detach {
 self.leave=nil;self.store=nil;self.openPath=nil;self.privateRequest=nil;self.playbackLayout=nil;
 self.requestNumber++;
 [self.web.configuration.userContentController removeScriptMessageHandlerForName:@"catalog"];
 self.web.navigationDelegate=nil;self.web.UIDelegate=nil;
 [self.web pauseAllMediaPlaybackWithCompletionHandler:nil];[self.web stopLoading];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView*)web {
 self.catalogReady=NO;[self showOffline];
}
- (void)webView:(WKWebView*)w didFailNavigation:(WKNavigation*)nav withError:(NSError*)error {
 if(error.code!=NSURLErrorCancelled)[self showOffline];
}
- (void)webView:(WKWebView*)w didFailProvisionalNavigation:(WKNavigation*)nav withError:(NSError*)error {
 if(error.code!=NSURLErrorCancelled)[self showOffline];
}
- (void)webView:(WKWebView*)w decidePolicyForNavigationAction:(WKNavigationAction*)a decisionHandler:(void (^)(WKNavigationActionPolicy))answer {
 if([self.downloads handle:a web:w]){answer(WKNavigationActionPolicyCancel);return;}
 NSURL *u=a.request.URL;
 BOOL https=[u.scheme isEqualToString:@"https"];
 BOOL local=https&&[u.host isEqualToString:@"getwatchpath.com"]&&!u.port&&[u.path hasPrefix:@"/catalog"];
 if(a.targetFrame&&!a.targetFrame.mainFrame){
  BOOL allowed=https||[u.scheme isEqualToString:@"about"]||[u.scheme isEqualToString:@"blob"];
  answer(allowed?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);return;
 }
 if(https&&a.navigationType==WKNavigationTypeLinkActivated&&(!local||!a.targetFrame)){
  NSSet *domains=[NSSet setWithArray:@[@"jikan.lucashdo.com",@"www.animefillerlist.com",@"www.detectiveconanworld.com",@"www.youtube.com",@"www.themoviedb.org",@"developer.themoviedb.org",@"www.tvmaze.com",@"myanimelist.net",@"anilist.co",@"opendatacommons.org",@"getwatchpath.com"]];
  if(u.host&&[domains containsObject:u.host])[[UIApplication sharedApplication] openURL:u options:@{} completionHandler:nil];
  answer(WKNavigationActionPolicyCancel);return;
 }
 answer(local&&a.targetFrame.isMainFrame?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (void)userContentController:(WKUserContentController*)c didReceiveScriptMessage:(WKScriptMessage*)m {
 if(m.webView!=self.web||!m.frameInfo.mainFrame||![m.frameInfo.securityOrigin.host isEqualToString:@"getwatchpath.com"]||![m.body isKindOfClass:NSString.class]||[m.body length]>4200000)return;
 NSDictionary *msg=[NSJSONSerialization JSONObjectWithData:[m.body dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
 if(![msg isKindOfClass:NSDictionary.class]||![msg[@"action"] isKindOfClass:NSString.class])return;
 if([msg[@"action"] isEqualToString:@"save"]&&[msg[@"id"] isKindOfClass:NSString.class]&&[msg[@"value"] isKindOfClass:NSString.class]&&
    ( [msg[@"id"] isEqualToString:@"file-json"]||[msg[@"id"] isEqualToString:@"file-ics"] )){
  NSString *ext=[msg[@"id"] isEqualToString:@"file-json"]?@"json":@"ics";
  NSString *name=[NSString stringWithFormat:@"WatchPath-%@.%@",NSUUID.UUID.UUIDString,ext];
  NSURL *file=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:name]];
  if(![msg[@"value"] writeToURL:file atomically:YES encoding:NSUTF8StringEncoding error:nil])return;
  UIActivityViewController *share=[[UIActivityViewController alloc] initWithActivityItems:@[file] applicationActivities:nil];
  share.popoverPresentationController.sourceView=self.view;
  share.popoverPresentationController.sourceRect=box(CGRectGetMidX(self.view.bounds),0,1,1);
  share.completionWithItemsHandler=^(UIActivityType type,BOOL completed,NSArray *items,NSError *error){[NSFileManager.defaultManager removeItemAtURL:file error:nil];};
  [self presentViewController:share animated:YES completion:nil];return;
 }
 if([msg[@"action"] isEqualToString:@"private"]&&self.privateRequest&&[msg[@"id"] isKindOfClass:NSNumber.class]&&[msg[@"value"] isKindOfClass:NSDictionary.class]&&[m.body length]<16000){
  self.privateRequest(msg[@"id"],msg[@"value"]);return;
 }
 if([msg[@"action"] isEqual:@"playbackLayout"]){
  if(self.playbackLayout&&[msg[@"expanded"] isKindOfClass:NSNumber.class])self.playbackLayout([msg[@"expanded"] boolValue]);
 }else if([msg[@"action"] isEqualToString:@"exit"])[self closeCatalog];
 else if([msg[@"action"] isEqualToString:@"watchPath"]&&[msg[@"id"] isKindOfClass:NSString.class]&&self.openPath){
  self.openPath(msg[@"id"]);[self closeCatalog];
 }else if([msg[@"action"] isEqualToString:@"ready"]){
  NSInteger serial=self.requestNumber;
  [self.web callAsyncJavaScript:@"window.receiveCatalog(JSON.parse(initial))" arguments:@{@"initial":self.initial} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id value,NSError *error){
   if(serial!=self.requestNumber)return;
   if(error){[self showOffline];return;}
   self.catalogReady=YES;[self.offlineView removeFromSuperview];self.offlineView=nil;
   [self.retryButton removeFromSuperview];self.retryButton=nil;
   [self.loadingIndicator stopAnimating];[self.web.scrollView.refreshControl endRefreshing];self.web.alpha=1;
  }];
 }else if([msg[@"action"] isEqualToString:@"save"]&&[msg[@"id"] isKindOfClass:NSString.class]&&[msg[@"value"] isKindOfClass:NSString.class]&&self.store)self.store(msg[@"id"],msg[@"value"]);
}
@end

// A horizontal drag belongs to this row. Vertical drags stay with the inbox.
@interface WPNoticeRow : UIView <UIGestureRecognizerDelegate>
@property(nonatomic,copy) void (^change)(void);
@property(nonatomic,copy) void (^removeNotice)(void);
- (instancetype)initWithFrame:(CGRect)frame unread:(BOOL)unread;
- (void)addControl:(UIView *)control;
@end

@implementation WPNoticeRow {
 UIView *front;
 UILabel *actionLabel;
 UIColor *accent;
 NSString *readAction;
 BOOL deleting;
}
- (instancetype)initWithFrame:(CGRect)frame unread:(BOOL)unread {
 if((self=[super initWithFrame:frame])){
  self.clipsToBounds=YES;
  self.layer.cornerRadius=14;
  front=[[UIView alloc] initWithFrame:self.bounds];
  [self addSubview:front];
  accent=rgb(unread?0xc1fa65:0xb6cbff);
  actionLabel=[[UILabel alloc] initWithFrame:CGRectZero];
  readAction=unread?@"Mark as\nread":@"Mark as\nunread";
  actionLabel.numberOfLines=2;
  actionLabel.font=[UIFont systemFontOfSize:13 weight:UIFontWeightSemibold];
  actionLabel.textAlignment=NSTextAlignmentCenter;
  actionLabel.layer.cornerRadius=12;
  actionLabel.clipsToBounds=YES;
  actionLabel.isAccessibilityElement=NO;
  [self addSubview:actionLabel];
  UIPanGestureRecognizer *pan=[[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(drag:)];
  pan.maximumNumberOfTouches=1;
  pan.cancelsTouchesInView=YES;
  pan.delegate=self;
  [self addGestureRecognizer:pan];
 }
 return self;
}
- (void)addControl:(UIView *)control {
 control.frame=CGRectOffset(control.frame,-self.frame.origin.x,-self.frame.origin.y);
 [front addSubview:control];
}
- (BOOL)gestureRecognizerShouldBegin:(UIGestureRecognizer *)gesture {
 if(![gesture isKindOfClass:UIPanGestureRecognizer.class])return YES;
 UIPanGestureRecognizer *pan=(UIPanGestureRecognizer *)gesture;
 CGPoint delta=[pan translationInView:self];
 if(CGPointEqualToPoint(delta,CGPointZero))delta=[pan velocityInView:self];
 return wpNoticeHorizontal(delta.x,delta.y);
}
- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture shouldBeRequiredToFailByGestureRecognizer:(UIGestureRecognizer *)other {
 return [other.view isKindOfClass:UIScrollView.class] && other==((UIScrollView *)other.view).panGestureRecognizer;
}
- (void)drag:(UIPanGestureRecognizer *)pan {
 CGPoint delta=[pan translationInView:self];
 CGFloat width=self.bounds.size.width;
 if(pan.state==UIGestureRecognizerStateBegan){
  deleting=(delta.x!=0?delta.x:[pan velocityInView:self].x)>0;
  actionLabel.text=deleting?@"Delete":readAction;
 }
 CGFloat distance=MIN(MAX(0,deleting?delta.x:-delta.x),112);
 CGFloat labelWidth=MAX(deleting?92:72,distance);
 if(pan.state==UIGestureRecognizerStateBegan || pan.state==UIGestureRecognizerStateChanged){
  BOOL ready=deleting?wpNoticeDelete(delta.x,delta.y,0):wpNoticeCommit(delta.x,delta.y,0);
  front.transform=CGAffineTransformMakeTranslation(deleting?distance:-distance,0);
  actionLabel.frame=box(deleting?distance-labelWidth:width-distance,0,labelWidth,self.bounds.size.height);
  actionLabel.backgroundColor=deleting?rgb(ready?0xc83946:0x592d35):(ready?accent:rgb(0x303947));
  actionLabel.textColor=ready&&!deleting?rgb(0x101720):UIColor.whiteColor;
  return;
 }
 CGFloat velocity=[pan velocityInView:self].x;
 if(pan.state==UIGestureRecognizerStateEnded && self.window &&
    (deleting?wpNoticeDelete(delta.x,delta.y,velocity):wpNoticeCommit(delta.x,delta.y,velocity))){
  [[[UISelectionFeedbackGenerator alloc] init] selectionChanged];
  if(deleting)self.removeNotice();else self.change();
  return;
 }
 [UIView animateWithDuration:UIAccessibilityIsReduceMotionEnabled()?0:0.18 delay:0
   options:UIViewAnimationOptionBeginFromCurrentState|UIViewAnimationOptionAllowUserInteraction animations:^{
    self->front.transform=CGAffineTransformIdentity;
    self->actionLabel.frame=box(self->deleting?-labelWidth:width,0,labelWidth,self.bounds.size.height);
   } completion:nil];
}
@end

@interface WatchPathController : UIViewController <WKNavigationDelegate,UIScrollViewDelegate,ASWebAuthenticationPresentationContextProviding>
@end
@implementation WatchPathController {
 JSContext *js;
 UIScrollView *scroll;
 UIView *content,*tabs;
 UIViewController *page;
 NSString *section,*pageOwner;
 BOOL watching,restoreOffset;
 CGFloat returnOffset;
 NSInteger routeVersion;
 WKWebView *auth;
 ASWebAuthenticationSession *oauth;
 UIButton *cancel,*checkLogin,*noticeUndo;
 BOOL probing, retriedLoad, handingOff;
 BOOL ready,loading,working,syncAgain,visible,reconnect,initialPull;
 BOOL launched,failed,checkingCatalog;
 NSTimeInterval lastCheck,lastAlertCheck,animeChecked;
 BOOL loadingCards;
 NSString *alertOwner,*alertSnapshot;
 NSInteger alertEpoch,inboxEpoch;
 NSCache *posterCache;
 NSURLSession *posterSession;
 NSMutableDictionary<NSString *,NSHashTable<UIImageView *> *> *posterRequests;
 NSString *requestedCards;
 BOOL discoverVisible;
 NSString *inboxLibrary;
 NSTimeInterval lastInbox;
 UILabel *message;
 UIButton *start;
 NSString *stage;
 NSInteger generation,attempt;
 double lastWidth,mainBarTop;
}
- (JSValue*)run:(NSString*)name {return [js[name] callWithArguments:[NSArray array]];}
- (void)persist {[[NSUserDefaults standardUserDefaults] setObject:[[self run:@"save"] toString] forKey:storage];}
- (void)viewDidLoad {
 [super viewDidLoad];
 self.view.backgroundColor=rgb(0x090b10);
 message=[UILabel new];message.textColor=rgb(0xc1fa65);message.numberOfLines=0;message.textAlignment=1;
 message.font=[UIFont systemFontOfSize:19 weight:0.35];
 NSString *last=[[NSUserDefaults standardUserDefaults] stringForKey:@"launch.stage"];
 message.text=[versionLine() stringByAppendingString:(last.length?[@"Last startup step: " stringByAppendingString:last]:@"Ready to open your watchlist")];
 [self.view addSubview:message];
 start=[self button:@"Open WatchPath" style:@"lime" size:17 tag:-5];
 [self.view addSubview:start];
}
- (void)step:(NSString*)s {
 stage=s;
 [[NSUserDefaults standardUserDefaults] setObject:s forKey:@"launch.stage"];
}
- (void)problem:(NSString*)reason {
 failed=1;launched=0;ready=0;loading=0;
 scroll.hidden=tabs.hidden=auth.hidden=cancel.hidden=1;
 message.hidden=0;
 message.text=[[[versionLine() stringByAppendingString:stage?:@"Startup"] stringByAppendingString:@"\n"] stringByAppendingString:reason?:@"Unable to continue"];
}
- (void)launchTracker {
 if(launched||failed)return;
 start.hidden=1;
 @try {
 [self step:@"Reading bundled files"];
 NSString *script=readFile(@"Plan",@"js"),*catalog=readFile(@"catalog",@"json");
 if(!script.length||!catalog.length){[self problem:@"Missing app resources"];return;}
 [self step:@"Loading planner"];
 js=[JSContext new];
 [js evaluateScript:readFile(@"Library",@"js")];
 if(js.exception){[self problem:@"Could not load collections"];return;}
 [js evaluateScript:readFile(@"EpisodeTypes",@"js")];
 if(js.exception){[self problem:@"Could not load episode labels"];return;}
 [js evaluateScript:readFile(@"Releases",@"js")];
 if(js.exception){[self problem:@"Could not load release dates"];return;}
 [js evaluateScript:script];
 if(!js||js.exception){[self problem:@"Could not start the planner"];return;}
 [self step:@"Opening saved progress"];
 NSString *saved=[[NSUserDefaults standardUserDefaults] stringForKey:storage]?:@"";
 JSValue *result=[js[@"setup"] callWithArguments:@[catalog,saved,[NSUUID UUID].UUIDString]];
 if(!result||js.exception){[self problem:@"Could not open progress. Your saved data was retained."];return;}
 reconnect=[result toBool];
 NSURLSessionConfiguration *posterConfig=NSURLSessionConfiguration.defaultSessionConfiguration;
 posterConfig.URLCache=[[NSURLCache alloc] initWithMemoryCapacity:6*1024*1024 diskCapacity:80*1024*1024 diskPath:@"WatchPathArt"];
 posterConfig.HTTPMaximumConnectionsPerHost=4;
 posterConfig.HTTPCookieStorage=nil;
 posterSession=[NSURLSession sessionWithConfiguration:posterConfig];
 posterCache=[NSCache new];posterCache.countLimit=90;posterCache.totalCostLimit=36*1024*1024;
 posterRequests=[NSMutableDictionary new];
 NSString *snapshot=[NSUserDefaults.standardUserDefaults stringForKey:@"wp.trending.v1"];
 if(snapshot)[js[@"discoverUpdate"] callWithArguments:@[snapshot,@YES]];
 NSString *animeIDs=[NSUserDefaults.standardUserDefaults stringForKey:@"wp.animeIDs.v1"];
 if(animeIDs)[js[@"libraryAnime"] callWithArguments:@[animeIDs]];
 NSString *feed=[[NSUserDefaults standardUserDefaults] stringForKey:@"watchpath.episodes.v1"];
 if(feed)[js[@"updateCatalog"] callWithArguments:@[feed]];
 NSString *labels=[NSUserDefaults.standardUserDefaults stringForKey:@"wp.animeLabels.v1"];
 if(labels)[js[@"installAnimeLabels"] callWithArguments:@[labels]];
 [self step:@"Preparing controls"];
 scroll=[UIScrollView new];scroll.delegate=self;scroll.contentInsetAdjustmentBehavior=2;[self.view addSubview:scroll];
 tabs=[UIView new];tabs.backgroundColor=rgb(0x15171e);[self.view addSubview:tabs];
 cancel=[self button:@"Close sign-in" style:@"panel" size:15 tag:-4];
 cancel.hidden=1;[self.view addSubview:cancel];
 checkLogin=[self button:@"Check sign-in" style:@"lime" size:14 tag:-6];
 checkLogin.hidden=1;[self.view addSubview:checkLogin];
 __weak WatchPathController *weakSelf=self;
 NSTimer *refreshTimer=[NSTimer scheduledTimerWithTimeInterval:30 repeats:1 block:^(NSTimer *t){
  if(UIApplication.sharedApplication.applicationState!=UIApplicationStateActive)return;
  [weakSelf syncOrReconnect];[weakSelf refreshCatalog];
 }];
 refreshTimer.tolerance=5;
 [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(syncOnWake:) name:UIApplicationDidBecomeActiveNotification object:nil];
 launched=1;
 alertOwner=[NSUserDefaults.standardUserDefaults stringForKey:@"wp.episodeAlerts.owner"];
 [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(receivedEpisodeTap:) name:@"wp.episodeTap" object:nil];
 [self refreshCatalog];
 [self step:@"Drawing home screen"];
 [self layoutTracker];
 if(failed)return;
 message.hidden=1;
 [self step:@""];
 [self updateEpisodeAlerts];[self refreshBellPermission];[self episodeTap];
 if(reconnect){reconnect=0;[self connect:0];}
 } @catch(...) { [self problem:@"Unable to complete this step"]; }
}
- (void)loadAnimeIndex {
 NSTimeInterval now=NSDate.date.timeIntervalSince1970;
 if(now-animeChecked<3600)return;
 animeChecked=now;
 NSURL *url=[NSURL URLWithString:@"https://getwatchpath.com/catalog/data/anime-ids.json"];
 __weak WatchPathController *weakSelf=self;
 [[[NSURLSession sharedSession] dataTaskWithURL:url completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
  NSString *json=nil;
  if(!error&&[response.URL isEqual:url]&&data.length<=450000)
   json=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  dispatch_async(dispatch_get_main_queue(),^{
   WatchPathController *c=weakSelf;
   if(!c||!c->launched)return;
   if(json&&[[c->js[@"libraryAnime"] callWithArguments:@[json]] toBool]){
    [NSUserDefaults.standardUserDefaults setObject:json forKey:@"wp.animeIDs.v1"];
    if(c->discoverVisible)[c draw:0];
   }else c->animeChecked-=3540;
  });
 }] resume];
}
- (void)loadDiscover:(BOOL)feed {
 NSString *address=@"https://getwatchpath.com/catalog/trending.json";
 if(!feed){
  if(loadingCards)return;
  NSString *ids=[[self run:@"discoverMissing"] toString];
  if(!ids.length||[ids isEqualToString:requestedCards])return;
  loadingCards=YES;requestedCards=ids;
  if([ids hasPrefix:@"related:"]){
   address=[@"https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-metadata?op=related&lang=en&seed=" stringByAppendingString:[ids substringFromIndex:8]];
  }else if([ids hasPrefix:@"scan:"]){
   address=[@"https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-metadata?op=scan&lang=en&keys=" stringByAppendingString:[ids substringFromIndex:5]];
  }else address=[@"https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-metadata?op=cards&lang=en&ids=" stringByAppendingString:ids];
 }
 NSURL *url=[NSURL URLWithString:address];
 NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:16];
 if(!feed)[request setValue:@"sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR" forHTTPHeaderField:@"apikey"];
 __weak WatchPathController *weakSelf=self;
 [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
  NSString *json=nil;
  if(!error&&[response.URL isEqual:url]&&[response isKindOfClass:NSHTTPURLResponse.class]&&((NSHTTPURLResponse *)response).statusCode==200&&data.length<=150000)
   json=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW,feed?0:350*NSEC_PER_MSEC),dispatch_get_main_queue(),^{
   WatchPathController *c=weakSelf;
   if(!c||!c->launched)return;
   if(!feed)c->loadingCards=NO;
   BOOL changed=json&&[[c->js[@"discoverUpdate"] callWithArguments:@[json,@(feed)]] toBool];
   if(changed&&feed)[NSUserDefaults.standardUserDefaults setObject:json forKey:@"wp.trending.v1"];
   if(c->discoverVisible){
    if(changed)[c draw:0];
    else if(!feed)[c loadDiscover:NO];
   }
  });
 }] resume];
}
- (void)loadPoster:(NSString *)path into:(UIImageView *)image {
 if(![path hasPrefix:@"/"]||path.length<5)return;
 UIImage *cached=[posterCache objectForKey:path];
 if(cached){image.image=cached;return;}
 if(!UIAccessibilityIsReduceMotionEnabled()){
  CABasicAnimation *pulse=[CABasicAnimation animationWithKeyPath:@"backgroundColor"];
  pulse.fromValue=(__bridge id)rgb(0x171c24).CGColor;pulse.toValue=(__bridge id)rgb(0x333e50).CGColor;
  pulse.duration=0.85;pulse.autoreverses=YES;pulse.repeatCount=11;
  [image.layer addAnimation:pulse forKey:@"loading"];
 }
 NSHashTable *waiting=posterRequests[path];
 if(waiting){[waiting addObject:image];return;}
 waiting=[NSHashTable weakObjectsHashTable];
 posterRequests[path]=waiting;
 [waiting addObject:image];
 NSURL *url=[NSURL URLWithString:[@"https://image.tmdb.org/t/p/w342" stringByAppendingString:path]];
 NSURLRequest *request=[NSURLRequest requestWithURL:url cachePolicy:NSURLRequestReturnCacheDataElseLoad timeoutInterval:18];
 [[posterSession dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
  UIImage *poster=nil;
  if(!error&&data.length&&data.length<=2500000&&[(NSHTTPURLResponse *)response statusCode]==200)
   poster=[UIImage imageWithData:data];
  if(poster)[self->posterCache setObject:poster forKey:path cost:(NSUInteger)(poster.size.width*poster.size.height*4)];
  dispatch_async(dispatch_get_main_queue(),^{
   [self->posterRequests removeObjectForKey:path];
   for(UIImageView *view in waiting){
         [view.layer removeAnimationForKey:@"loading"];
     if(!poster){view.image=[UIImage systemImageNamed:@"film"];view.contentMode=UIViewContentModeCenter;view.tintColor=rgb(0x969ca8);continue;}
    view.image=poster;
    if(!UIAccessibilityIsReduceMotionEnabled()){
     view.alpha=0.4;
     [UIView animateWithDuration:0.18 animations:^{view.alpha=1;}];
    }
   }
  });
 }] resume];
}

- (void)refreshAnimeLabels {
 NSURL *url=[NSURL URLWithString:@"https://raw.githubusercontent.com/ashwolf8/watchpath/anime-live/labels.json"];
 NSURLRequest *request=[NSURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:15];
 __weak WatchPathController *weakSelf=self;
 [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
  if(error||![response.URL isEqual:url]||![response isKindOfClass:NSHTTPURLResponse.class]||
     ((NSHTTPURLResponse *)response).statusCode!=200||data.length>1000000)return;
  NSString *json=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  dispatch_async(dispatch_get_main_queue(),^{
   WatchPathController *c=weakSelf;
   if(!json||!c||!c->launched)return;
   int result=[[c->js[@"installAnimeLabels"] callWithArguments:@[json]] toInt32];
   if(result){
    [NSUserDefaults.standardUserDefaults setObject:json forKey:@"wp.animeLabels.v1"];
    if(result==2)[c draw:0];
   }
  });
 }] resume];
}

- (void)refreshCatalog {
 if(!launched || checkingCatalog)return;
 if(NSDate.date.timeIntervalSince1970-lastInbox>=300)[self fetchInbox:NO];
 if(alertOwner&&NSDate.date.timeIntervalSince1970-lastAlertCheck>=3600)[self updateEpisodeAlerts];
 NSTimeInterval now=NSDate.date.timeIntervalSince1970;
 if(lastCheck>0 && now>=lastCheck && now-lastCheck<3600)return;
 lastCheck=now;
 requestedCards=nil;
 [self refreshAnimeLabels];
 [self loadDiscover:YES];
 [self updateEpisodeAlerts];
 if([[self run:@"refreshDates"] toBool])[self draw:0];
 checkingCatalog=YES;
 NSURL *url=[NSURL URLWithString:@"https://raw.githubusercontent.com/ashwolf8/watchpath/catalog-live/episodes.json"];
 NSURLRequest *request=[NSURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:15];
 __weak WatchPathController *weakSelf=self;
 [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
  NSString *json=nil;
  if(!error && [response isKindOfClass:[NSHTTPURLResponse class]] &&
     ((NSHTTPURLResponse *)response).statusCode==200 && data.length<=200000 && [response.URL isEqual:url])
   json=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  dispatch_async(dispatch_get_main_queue(),^{
   WatchPathController *c=weakSelf;
   if(!c)return;
   c->checkingCatalog=NO;
   if(!json || !c->launched)return;
   int result=[[c->js[@"updateCatalog"] callWithArguments:@[json]] toInt32];
   if(result>0)[[NSUserDefaults standardUserDefaults] setObject:json forKey:@"watchpath.episodes.v1"];
   if(result==2)[c draw:0];
  });
 }] resume];
}

- (void)didReceiveMemoryWarning {
 [super didReceiveMemoryWarning];
 [posterCache removeAllObjects];
}
- (void)syncOrReconnect {
 if(!launched)return;
 if(!ready&&!loading&&!visible&&!oauth&&[[self run:@"dirty"] toBool]&&[[[self run:@"accountOwner"] toString] length]){
  [self connect:0];return;
 }
 [self sync];
}
- (void)syncOnWake:(NSNotification*)note {if(launched){[self refreshCatalog];[self updateEpisodeAlerts];[self refreshBellPermission];[self episodeTap];[self syncOrReconnect];}}
- (void)viewDidAppear:(BOOL)anim {
 [super viewDidAppear:anim];
 if(launched&&ready){[self draw:0];[self sync];}

}
- (void)viewDidLayoutSubviews {
 [super viewDidLayoutSubviews];
 [self layoutTracker];
}
- (void)scrollViewDidScroll:(UIScrollView *)view {
 if(view!=scroll||tabs.superview!=scroll)return;
 CGRect frame=tabs.frame;
 frame.origin.y=MAX(mainBarTop,scroll.contentOffset.y);
 tabs.frame=frame;
}
- (void)layoutTracker {
 UIEdgeInsets e=self.view.safeAreaInsets;
 double w=self.view.bounds.size.width,h=self.view.bounds.size.height-e.top-e.bottom;
 message.frame=box(16,e.top+h*0.31,w-32,130);
 start.frame=box(34,e.top+h*0.31+148,w-68,52);
 if(!launched||w<=0||h<100)return;
 BOOL atTop=tabs.superview==scroll;
 CGFloat header=page?MIN(h,122*w/375.0):0;
 scroll.frame=box(0,e.top,w,page?header:(atTop?h:h-57));
 if(page)page.view.frame=box(e.left,e.top+(watching?0:header),w-e.left-e.right,MAX(0,h-(watching?0:header)));
 if(!atTop)tabs.frame=box(0,e.top+h-57,w,57);
 noticeUndo.frame=box(16,CGRectGetMaxY(scroll.frame)-56,w-32,48);
 cancel.frame=box(8,e.top,w*0.5-12,42);checkLogin.frame=box(4+w*0.5,e.top,w*0.5-12,42);auth.frame=box(0,e.top+46,w,h-46);
 if(w!=lastWidth&&w>0){lastWidth=w;[self draw:0];}
}
- (UIButton*)button:(NSString*)title style:(NSString*)style size:(double)size tag:(NSInteger)tag {
 UIButton *b=[UIButton buttonWithType:0];b.tag=tag;
 if([style isEqualToString:@"markRead"]||[style isEqualToString:@"markUnread"]){
  BOOL read=[style isEqualToString:@"markRead"];
  UIImageSymbolConfiguration *cfg=[UIImageSymbolConfiguration configurationWithPointSize:size weight:UIImageSymbolWeightMedium];
  [b setImage:[UIImage systemImageNamed:read?@"checkmark":@"envelope.badge" withConfiguration:cfg] forState:UIControlStateNormal];
  b.tintColor=rgb(read?0xc1fa65:0xb3bece);
  b.backgroundColor=rgb(read?0x243123:0x202530);
  b.layer.cornerRadius=13;
  b.accessibilityLabel=title;
  b.accessibilityHint=@"Updates this notification without opening the episode";
  [b addTarget:self action:@selector(press:) forControlEvents:UIControlEventTouchUpInside];
  return b;
 }
 if([style hasPrefix:@"notice"]){
  BOOL unread=[style isEqualToString:@"noticeNew"];
  b.backgroundColor=rgb(unread?0x1c2420:0x181c23);
  b.layer.cornerRadius=14;
  b.contentHorizontalAlignment=UIControlContentHorizontalAlignmentLeft;
  b.contentEdgeInsets=UIEdgeInsetsMake(7,27,7,13);
  b.titleLabel.numberOfLines=3;
  b.titleLabel.font=[UIFont systemFontOfSize:size weight:UIFontWeightSemibold];
  b.titleLabel.lineBreakMode=NSLineBreakByTruncatingTail;
  [b setTitle:title forState:UIControlStateNormal];
  [b setTitleColor:rgb(unread?0xffffff:0xaeb7c6) forState:UIControlStateNormal];
  b.accessibilityValue=unread?@"Unread":@"Read";
  if(unread){
   UIView *dot=[[UIView alloc] initWithFrame:box(11,15,8,8)];
   dot.userInteractionEnabled=NO;dot.layer.cornerRadius=4;dot.backgroundColor=rgb(0xc1fa65);[b addSubview:dot];
  }
  [b addTarget:self action:@selector(press:) forControlEvents:UIControlEventTouchUpInside];
  return b;
 }
 if([style hasPrefix:@"alertBell"]){
  BOOL enabled=[style isEqualToString:@"alertBellOn"];
  BOOL blocked=[style isEqualToString:@"alertBellBlocked"];
  NSString *symbol=blocked?@"bell.slash":enabled?@"bell.fill":@"bell";
  UIImageSymbolConfiguration *config=[UIImageSymbolConfiguration configurationWithPointSize:size weight:UIImageSymbolWeightMedium];
  [b setImage:[UIImage systemImageNamed:symbol withConfiguration:config] forState:UIControlStateNormal];
  b.tintColor=rgb(enabled?0xc1fa65:0xd8dce5);
  b.backgroundColor=rgb(enabled?0x202c19:0x191d25);
  b.layer.borderWidth=1;b.layer.borderColor=rgb(enabled?0x54693d:0x353b47).CGColor;
  b.accessibilityLabel=@"New episodes";
  b.accessibilityValue=title;
  b.accessibilityHint=@"Opens the notification inbox";
  [b addTarget:self action:@selector(press:) forControlEvents:UIControlEventTouchUpInside];
  return b;
 }
 BOOL bright=[style isEqualToString:@"lime"],link=[style isEqualToString:@"link"];
 BOOL filler=[style isEqualToString:@"Filler"],recap=[style isEqualToString:@"Recap"];
 b.backgroundColor=rgb(filler?0xffa354:recap?0xc4a0ff:bright?0xc1fa65:link?0x090b10:0x1b1e26);
 [b setTitle:title forState:0];[b setTitleColor:rgb((bright||filler||recap)?0x0c0e12:link?0xc1fa65:0xf6f7fa) forState:0];
 b.titleLabel.font=[UIFont systemFontOfSize:size weight:0.3];b.titleLabel.numberOfLines=2;b.titleLabel.textAlignment=1;
 b.titleLabel.adjustsFontSizeToFitWidth=1;b.titleLabel.minimumScaleFactor=0.72;
 if([style isEqualToString:@"removeResume"]){
  b.accessibilityLabel=@"Remove from Continue Watching";
  b.accessibilityHint=@"Keeps your saved title and playback progress.";
 }
 if([style isEqualToString:@"clearAll"]){
  b.backgroundColor=rgb(0x302027);
  [b setTitleColor:rgb(0xffa6ac) forState:UIControlStateNormal];
  b.accessibilityHint=@"Deletes all read and unread notifications. Undo is available for eight seconds.";
 }
 b.layer.cornerRadius=12;b.clipsToBounds=1;
 [b addTarget:self action:@selector(press:) forControlEvents:64];return b;
}
- (void)draw:(BOOL)top {
 if(lastWidth<=0||failed)return;
 @try { [self paint:top]; } @catch(...) { [self step:@"Rendering"];[self problem:@"Unable to complete this step"]; }
}
- (void)paint:(BOOL)top {
 themeAccent=[[self run:@"activeColor"] toUInt32];
 if(page&&![pageOwner isEqual:[[self run:@"historyOwner"] toString]])[self removePage];
 NSArray *model=[[js[@"render"] callWithArguments:@[section?:@""]] toArray];
 if(js.exception||model.count<4){[self problem:@"Planner returned an invalid screen"];return;}
 if(![model[2] isEqualToString:@"Inbox"])[self clearNoticeUndo];
 discoverVisible=[model[2] isEqualToString:@"Stats"]||[model[2] isEqualToString:@"Discover"]||[model[2] isEqualToString:@"Library"];
 if([model[2] isEqualToString:@"Library"])[self loadAnimeIndex];
 if(discoverVisible)[self loadDiscover:NO];
 NSArray *items=model[0];
 double scale=lastWidth/375.0,height=[model[1] doubleValue]*scale+(noticeUndo?56:0);
 CGPoint offset=scroll.contentOffset;
 if(!page&&restoreOffset){offset.y=returnOffset;restoreOffset=NO;}
 [content removeFromSuperview];content=[[UIView alloc] initWithFrame:box(0,0,lastWidth,height)];
 WPNoticeRow *noticeRow=nil;
 for(NSUInteger i=0;i<items.count;i++){
  NSArray *r=items[i];NSString *kind=r[0],*s=r[1],*style=r[7];
  CGRect frame=box([r[2] doubleValue]*scale,[r[3] doubleValue]*scale,[r[4] doubleValue]*scale,[r[5] doubleValue]*scale);
  double size=[r[6] doubleValue]*scale;NSInteger tag=[r[8] integerValue];
  UIView *v;
  if([kind isEqualToString:@"text"]){
   UILabel *l=[UILabel new];l.text=s;l.numberOfLines=0;l.adjustsFontSizeToFitWidth=1;l.minimumScaleFactor=0.68;
   l.font=[UIFont systemFontOfSize:size weight:[style isEqualToString:@"mut"]?0:0.36];
   l.textColor=rgb([style isEqualToString:@"Filler"]?0xffa354:[style isEqualToString:@"Recap"]?0xc4a0ff:[style isEqualToString:@"mut"]?0xb8bdc9:[style isEqualToString:@"green"]?0xc1fa65:0xffffff);v=l;
  }else if([kind isEqualToString:@"image"]){
   UIImageView *iv=[UIImageView new];iv.backgroundColor=rgb(0x1b1e26);
   NSString *p=[[NSBundle mainBundle] pathForResource:([s hasPrefix:@"lib-"]?[[s componentsSeparatedByString:@"-season-"] firstObject]:s) ofType:@"webp" inDirectory:@"Posters"];
   if([style isEqualToString:@"avatar"]&&[s hasPrefix:@"data:image/jpeg;base64,"]&&s.length<25000){
    iv.image=[UIImage imageWithData:[[NSData alloc] initWithBase64EncodedString:[s substringFromIndex:23] options:0]];
   }else if([style isEqualToString:@"remote"])[self loadPoster:s into:iv];
   else if(p){
    UIImage *local=[posterCache objectForKey:p];
    if(!local){local=[UIImage imageWithContentsOfFile:p];if(local)[posterCache setObject:local forKey:p cost:(NSUInteger)(local.size.width*local.size.height*4)];}
    iv.image=local;
   }
   iv.contentMode=2;iv.clipsToBounds=1;iv.layer.cornerRadius=13;v=iv;
  }else if([kind isEqualToString:@"bar"]){
   v=[UIView new];v.backgroundColor=rgb([style isEqualToString:@"lime"]?0xc1fa65:0x2b2e36);v.layer.cornerRadius=3;
  }else v=[self button:s style:style size:size tag:tag];
  v.frame=frame;if([style hasPrefix:@"alertBell"])v.layer.cornerRadius=frame.size.height/2;
  if([style hasPrefix:@"notice"]&&r.count>9){
   NSString *key=r[9];
   BOOL unread=[style isEqualToString:@"noticeNew"];
   __weak WatchPathController *weakSelf=self;
   void (^toggle)(void)=^{
    WatchPathController *c=weakSelf;
    if(!c)return;
    [c->js[@"markNotice"] callWithArguments:@[key,@(unread)]];
    [c refresh:0];
   };
   UIAction *change=[UIAction actionWithTitle:unread?@"Mark as read":@"Mark as unread" image:[UIImage systemImageNamed:unread?@"checkmark":@"envelope.badge"] identifier:nil handler:^(UIAction *action){toggle();}];
   void (^remove)(void)=^{[weakSelf deleteNotice:key];};
   UIAction *trash=[UIAction actionWithTitle:@"Delete notification" image:[UIImage systemImageNamed:@"trash"] identifier:nil handler:^(UIAction *action){remove();}];
   trash.attributes=UIMenuElementAttributesDestructive;
   ((UIButton *)v).menu=[UIMenu menuWithChildren:@[change,trash]];
   CGRect rowFrame=box(frame.origin.x,frame.origin.y,lastWidth-2*frame.origin.x,frame.size.height);
   noticeRow=[[WPNoticeRow alloc] initWithFrame:rowFrame unread:unread];
   noticeRow.change=toggle;
   noticeRow.removeNotice=remove;
   [noticeRow addControl:v];
   [content addSubview:noticeRow];
  }else if(noticeRow && ([style isEqualToString:@"markRead"] || [style isEqualToString:@"markUnread"])){
   [noticeRow addControl:v];
   noticeRow=nil;
  }else{
   noticeRow=nil;
   [content addSubview:v];
  }
  if([style hasPrefix:@"alertBell"]&&[s integerValue]>0){
   NSInteger n=[s integerValue];
   CGFloat w=n>99?30:n>9?23:19;
   UILabel *badge=[[UILabel alloc] initWithFrame:box(frame.size.width-w+5,-3,w,19)];
   badge.text=n>99?@"99+":[NSString stringWithFormat:@"%ld",(long)n];
   badge.font=[UIFont boldSystemFontOfSize:11];badge.textAlignment=NSTextAlignmentCenter;
   badge.backgroundColor=rgb(0xc1fa65);badge.textColor=rgb(0x0c100b);
   badge.layer.cornerRadius=9.5;badge.clipsToBounds=YES;
   badge.layer.borderWidth=1.5;badge.layer.borderColor=rgb(0x090b10).CGColor;
   badge.isAccessibilityElement=NO;[v addSubview:badge];
  }
  if(tag&&[kind isEqualToString:@"image"]){
   UIButton *hit=[UIButton buttonWithType:0];hit.tag=tag;hit.frame=frame;
   if(r.count>9)hit.accessibilityLabel=r[9];
   if([style isEqualToString:@"remote"]&&!s.length){
    [hit setImage:[UIImage systemImageNamed:@"film"] forState:UIControlStateNormal];
    hit.tintColor=rgb(0xb3bece);
   }
   [hit addTarget:self action:@selector(press:) forControlEvents:64];[content addSubview:hit];
  }
 }
 if(top&&!UIAccessibilityIsReduceMotionEnabled()){
  content.alpha=0.6;
  [UIView animateWithDuration:0.16 animations:^{self->content.alpha=1;}];
 }
 BOOL library=[model[3] boolValue];
 UIEdgeInsets safe=self.view.safeAreaInsets;
 double available=self.view.bounds.size.height-safe.top-safe.bottom;
 scroll.scrollEnabled=!page;
 scroll.frame=box(0,safe.top,lastWidth,page?height:available-(library?0:57));
 [scroll addSubview:content];scroll.contentSize=(CGSize){lastWidth,height};
 double maxY=height-scroll.bounds.size.height;
 scroll.contentOffset=(CGPoint){0,top||maxY<0?0:offset.y>maxY?maxY:offset.y};
 [tabs removeFromSuperview];tabs=[UIView new];tabs.backgroundColor=rgb(0x090b10);
 if(library){
  NSDictionary *navigation=model[4];
  NSArray *items=navigation[@"items"];
  mainBarTop=[navigation[@"top"] doubleValue]*scale;
  double width=lastWidth/items.count;
  tabs.frame=box(0,MAX(mainBarTop,scroll.contentOffset.y),lastWidth,57*scale);
  for(NSUInteger i=0;i<items.count;i++){
   NSArray *item=items[i];
   BOOL active=[item[3] boolValue];
   UIButtonConfiguration *cfg=[UIButtonConfiguration plainButtonConfiguration];
   cfg.image=[UIImage systemImageNamed:item[1] withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:17]];
   cfg.imagePlacement=NSDirectionalRectEdgeTop;cfg.imagePadding=4;
   cfg.contentInsets=NSDirectionalEdgeInsetsMake(2,0,2,0);
   cfg.baseForegroundColor=rgb(active?0xc1fa65:0xb3bece);
   cfg.attributedTitle=[[NSAttributedString alloc] initWithString:item[0] attributes:@{NSFontAttributeName:[UIFont systemFontOfSize:MIN(11,width/5.4) weight:UIFontWeightMedium]}];
   UIButton *b=[UIButton buttonWithConfiguration:cfg primaryAction:nil];
   b.titleLabel.numberOfLines=1;b.titleLabel.adjustsFontSizeToFitWidth=YES;b.titleLabel.minimumScaleFactor=.75;
   b.tag=[item[2] integerValue];b.frame=box(width*i,0,width,CGRectGetHeight(tabs.bounds));
   b.accessibilityLabel=item[0];
   if(active){
    b.accessibilityTraits|=UIAccessibilityTraitSelected;
    UIView *mark=[[UIView alloc] initWithFrame:box(width*.28,CGRectGetHeight(tabs.bounds)-3,width*.44,3)];
    mark.backgroundColor=rgb(0xc1fa65);mark.layer.cornerRadius=1.5;mark.userInteractionEnabled=NO;
    [b addSubview:mark];
   }
   [b addTarget:self action:@selector(press:) forControlEvents:UIControlEventTouchUpInside];
   [tabs addSubview:b];
  }
 }else{
  tabs.frame=box(0,safe.top+available-57,lastWidth,57);
  NSArray *names=@[@"Home",@"Watchlist",@"Progress"];
  for(NSInteger i=0;i<3;i++){
   UIButton *b=[self button:names[i] style:[model[2] isEqualToString:names[i]]?@"link":@"panel" size:14 tag:-1-i];
   b.frame=box(lastWidth*i/3+3,5,lastWidth/3-6,46);[tabs addSubview:b];
  }
 }
 if(library)[scroll addSubview:tabs];else if(!visible)[self.view addSubview:tabs];
 if(page)[self layoutTracker];
}
// Keep a single child below the same navigation used by Discover and Library.
- (void)removePage {
 if(!page)return;
 ++routeVersion;
 [page willMoveToParentViewController:nil];
 if([page isKindOfClass:WPCatalog.class])[(WPCatalog*)page detach];
 if([page isKindOfClass:WPLibrary.class])[(WPLibrary*)page stop];
 [page.view removeFromSuperview];[page removeFromParentViewController];
 page=nil;section=nil;pageOwner=nil;watching=NO;restoreOffset=YES;
 scroll.hidden=visible;scroll.accessibilityElementsHidden=NO;
}
- (void)showPage:(UIViewController*)child section:(NSString*)kind {
 if(!page)returnOffset=scroll.contentOffset.y;
 [self removePage];++routeVersion;
 page=child;section=kind;pageOwner=[[self run:@"historyOwner"] toString];
 [self clearNoticeUndo];[self addChildViewController:child];
 child.view.tintColor=rgb(0xc1fa65);child.view.hidden=visible;
 [self.view insertSubview:child.view aboveSubview:scroll];
 [self draw:YES];[child didMoveToParentViewController:self];
 UIAccessibilityPostNotification(UIAccessibilityScreenChangedNotification,nil);
}
- (WPDownloadHook*)downloadHook:(UIViewController*)vc film:(NSString*)film {
 WPDownloadHook *hook=[WPDownloadHook new];hook.host=vc;
 NSString *scope=[[self run:@"travelOwner"] toString];
 __weak WatchPathController *weak=self;
 __weak UIViewController *source=vc;
 hook.showDownloads=^{
  WatchPathController *c=weak;
  if(!c||![scope isEqual:[[c run:@"travelOwner"] toString]])return;
  if([source isKindOfClass:WPPlayer.class])[(WPPlayer*)source exitThen:^{[weak showOfflineLibrary];}];
  else if(c->page==source)[c showOfflineLibrary];
 };
 hook.resolve=^NSDictionary*(NSString *path,NSString *title,NSNumber *index){
  WatchPathController *c=weak;
  if(!c||!scope.length||![scope isEqual:[[c run:@"travelOwner"] toString]])return nil;
  return [[c->js[@"travelItem"] callWithArguments:@[path,title,film?:@"",index]] toDictionary];
 };
 return hook;
}
- (void)showOfflineLibrary {
 if([page isKindOfClass:WPLibrary.class]){[(WPLibrary*)page refresh];return;}
 NSInteger ticket=++routeVersion;
 NSString *scope=[[self run:@"travelOwner"] toString];
 if(!scope.length){WPAlert(self,@"Main profile only",@"Switch to Main for offline videos. Other profiles require online viewing checks.");return;}
 __weak WatchPathController *weak=self;
 void (^open)(void)=^{
  WatchPathController *c=weak;
  if(!c||c->routeVersion!=ticket||c.presentedViewController||![scope isEqual:[[c run:@"travelOwner"] toString]])return;
  WPLibrary *list=[[WPLibrary alloc] initWithStyle:UITableViewStyleInsetGrouped];
  list.scope=scope;
  list.position=^NSDictionary*(NSDictionary *item){
   WatchPathController *live=weak;
   if(!live)return nil;
   return [[live->js[@"travelPosition"] callWithArguments:@[item]] toDictionary];
  };
  list.save=^(NSDictionary *item,NSInteger sec,NSInteger duration,BOOL ended){
   WatchPathController *live=weak;
   if(live&&[[live->js[@"travelSave"] callWithArguments:@[item,@(sec),@(duration),@(ended)]] toBool]){
    [live persist];if(ended)[live sync];
   }
  };
  [c showPage:list section:@"downloads"];
 };
 if([scope isEqual:@"guest"]){open();return;}
 LAContext *context=[LAContext new];
 if(![context canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:nil]){
  WPAlert(self,@"Device lock required",@"Set an iPhone passcode to protect downloads on a signed-in profile.");return;
 }
 [context evaluatePolicy:LAPolicyDeviceOwnerAuthentication localizedReason:@"Open your offline WatchPath library" reply:^(BOOL ok,NSError *error){
  if(ok)dispatch_async(dispatch_get_main_queue(),open);
 }];
}
- (void)openCatalogKind:(NSString *)kind {
  // A loaded title grid can change categories without fetching the app again.
  // Schedule by itself never initializes search, so start a fresh grid from there.
  if([page isKindOfClass:WPCatalog.class]&&[@[@"movie",@"tv",@"anime",@"schedule"] containsObject:kind]&&[pageOwner isEqual:[[self run:@"historyOwner"] toString]]){
   WPCatalog *current=(WPCatalog*)page;
   if(current.catalogReady&&current.startedWithTitles){
    NSInteger ticket=++routeVersion;
    section=kind;current.kind=kind;
    current.initial=[[js[@"catalogState"] callWithArguments:@[kind]] toString];
    [self draw:YES];
    [current.web callAsyncJavaScript:@"return !!window.watchPathSection?.(kind)" arguments:@{@"kind":kind} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id ok,NSError *error){
     if(self->routeVersion!=ticket||self->page!=current)return;
     if(error||![ok isEqual:@YES])[current loadCatalog];
     else UIAccessibilityPostNotification(UIAccessibilityScreenChangedNotification,nil);
    }];
    return;
   }
  }
  WPCatalog *vc=[WPCatalog new];
  vc.kind=kind;
  vc.downloads=[self downloadHook:vc film:nil];

  vc.initial=[[js[@"catalogState"] callWithArguments:@[kind]] toString];
  __weak WatchPathController *weakSelf=self;
  __weak WPCatalog *weakCatalog=vc;
  vc.leave=^{
   WatchPathController *c=weakSelf;
   if(!c||c->page!=weakCatalog)return;
   [c removePage];[c draw:NO];
  };
  vc.playbackLayout=^(BOOL expanded){
   WatchPathController *c=weakSelf;
   if(!c||c->page!=weakCatalog)return;
   c->watching=expanded;c->scroll.hidden=c->visible||expanded;
   c->scroll.accessibilityElementsHidden=expanded;
   weakCatalog.web.scrollView.refreshControl.enabled=!expanded;
   [c layoutTracker];
  };
  vc.privateRequest=^(NSNumber *requestId, NSDictionary *payload){
   WatchPathController *c=weakSelf;
   if(!c||!weakCatalog)return;
   void (^reply)(NSDictionary *)=^(NSDictionary *result){
    [weakCatalog.web callAsyncJavaScript:@"window.watchReply(token,result)" arguments:@{@"token":requestId,@"result":result} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
   };
   NSString *owner=[[c run:@"accountOwner"] toString];
   if(!owner.length||!c->ready||![c->auth.URL.absoluteString isEqualToString:endpoint]){reply(@{@"status":@"offline"});return;}
   [c->auth callAsyncJavaScript:@"return await window.wpAccount.tools(payload,owner)" arguments:@{@"payload":payload,@"owner":owner} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id res,NSError *error){
    WatchPathController *live=weakSelf;
    if(!live||!weakCatalog||live->page!=weakCatalog||![owner isEqualToString:[[live run:@"accountOwner"] toString]])return;
    if(error||![res isKindOfClass:NSDictionary.class]){reply(@{@"status":@"offline"});return;}
    if([payload[@"op"] isEqual:@"enter"]&&[res[@"status"] isEqual:@"ok"]&&[payload[@"slot"] isKindOfClass:NSString.class]){
     if([[live->js[@"catalogWrite"] callWithArguments:@[@"switch",payload[@"slot"]]] toBool]){
      [live clearNoticeUndo];[live refresh:1];[weakCatalog closeCatalog];return;
     }
    }
    reply(res);
   }];
  };
  vc.openPath=^(NSString *path){
   WatchPathController *c=weakSelf;
   if(c&&c->page==weakCatalog&&[[c->js[@"openPath"] callWithArguments:@[path,weakCatalog.kind]] toBool]){
    [c removePage];[c draw:1];
   }
  };
  vc.store=^(NSString *key,NSString *value){
   WatchPathController *c=weakSelf;
   if(!c||!weakCatalog||c->page!=weakCatalog||![c->pageOwner isEqual:[[c run:@"historyOwner"] toString]])return;
   if([key isEqualToString:@"switch"]&&[[[c run:@"accountOwner"] toString] length])return;
   if([[c->js[@"catalogWrite"] callWithArguments:@[key,value]] toBool]){
    if([key isEqualToString:@"switch"]||[key isEqualToString:@"reset-title"]||[key isEqualToString:@"restore"]){
     [c clearNoticeUndo];[c refresh:1];[weakCatalog closeCatalog];return;
    }
    if([key isEqualToString:@"offline-guide"]){[c persist];return;}
    weakCatalog.initial=[[c->js[@"catalogState"] callWithArguments:@[weakCatalog.kind]] toString];
    if([key isEqualToString:@"recent"]){[c persist];return;}
    if([key containsString:@"-"]&&![key hasPrefix:@"p:"]){[c persist];if(c->discoverVisible)[c draw:0];if([[c run:@"dirty"] toBool])[c sync];}
    else [c refresh:0];
   }
  };
  [self showPage:vc section:kind];
}
// Local episode alerts are opt-in and scoped to the library on this phone.
- (void)alertLine:(NSString *)text {
 [js[@"alertStatus"] callWithArguments:@[text]];
 [self draw:0];
}
- (void)stopEpisodeAlerts {
 ++alertEpoch; alertSnapshot=nil; alertOwner=nil; lastAlertCheck=0;
 [NSUserDefaults.standardUserDefaults removeObjectForKey:@"wp.episodeAlerts.owner"];
 [NSUserDefaults.standardUserDefaults removeObjectForKey:@"wp.episodeAlerts.input"];
 [UNUserNotificationCenter.currentNotificationCenter removeAllPendingNotificationRequests];
 [UNUserNotificationCenter.currentNotificationCenter removeAllDeliveredNotifications];
 [self alertLine:@"Off"];
}
- (NSString *)currentAlertOwner {
 return [@"library:" stringByAppendingString:[[self run:@"accountOwner"] toString]?:@""];
}
- (void)showEpisodeSettings {
 [UNUserNotificationCenter.currentNotificationCenter getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings){
  dispatch_async(dispatch_get_main_queue(),^{
   if(self.presentedViewController)return;
   if(settings.authorizationStatus==UNAuthorizationStatusDenied){
    if(self->alertOwner)[self stopEpisodeAlerts];
    [self alertLine:@"Off · Check Settings"];
    UIAlertController *blocked=[UIAlertController alertControllerWithTitle:@"Episode alerts are blocked" message:@"Allow notifications for WatchPath in Settings, then return here to enable episode alerts." preferredStyle:UIAlertControllerStyleAlert];
    [blocked addAction:[UIAlertAction actionWithTitle:@"Close" style:UIAlertActionStyleCancel handler:nil]];
    [blocked addAction:[UIAlertAction actionWithTitle:@"Open Settings" style:UIAlertActionStyleDefault handler:^(UIAlertAction *action){
     [UIApplication.sharedApplication openURL:[NSURL URLWithString:UIApplicationOpenSettingsURLString] options:@{} completionHandler:nil];
    }]];
    [self presentViewController:blocked animated:YES completion:nil];return;
   }
   if(!self->alertOwner){[self alertLine:@"Off"];[self toggleEpisodeAlerts];return;}
   NSString *summary=[[self run:@"alertSummary"] toString];
   UIAlertController *dialog=[UIAlertController alertControllerWithTitle:@"Episode alerts" message:[NSString stringWithFormat:@"%@\nAlerts follow your saved shows and watch paths. Date-only reminders arrive at 9 AM local time.",summary] preferredStyle:UIAlertControllerStyleAlert];
   [dialog addAction:[UIAlertAction actionWithTitle:@"Close" style:UIAlertActionStyleCancel handler:nil]];
   [dialog addAction:[UIAlertAction actionWithTitle:@"Turn off alerts" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *action){[self stopEpisodeAlerts];}]];
   [self presentViewController:dialog animated:YES completion:nil];
  });
 }];
}
- (void)refreshBellPermission {
 [UNUserNotificationCenter.currentNotificationCenter getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings){
  dispatch_async(dispatch_get_main_queue(),^{
   if(!self->launched)return;
   if(settings.authorizationStatus==UNAuthorizationStatusDenied){
    if(self->alertOwner)[self stopEpisodeAlerts];
    [self alertLine:@"Off · Check Settings"];
   }else if(!self->alertOwner)[self alertLine:@"Off"];
  });
 }];
}
- (void)toggleEpisodeAlerts {
 if(alertOwner){[self stopEpisodeAlerts];return;}
 NSString *owner=[self currentAlertOwner];
 UIAlertController *dialog=[UIAlertController alertControllerWithTitle:@"Get episode alerts?" message:@"Saved shows and followed paths use their scheduled premiere time, or 9 AM local time if only a date is known. WatchPath sends series IDs and time zone to its schedule service. Open the app regularly to refresh future alerts." preferredStyle:UIAlertControllerStyleAlert];
 [dialog addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
 [dialog addAction:[UIAlertAction actionWithTitle:@"Enable alerts" style:UIAlertActionStyleDefault handler:^(UIAlertAction *action){
  [UNUserNotificationCenter.currentNotificationCenter requestAuthorizationWithOptions:UNAuthorizationOptionAlert|UNAuthorizationOptionSound completionHandler:^(BOOL granted,NSError *error){
   dispatch_async(dispatch_get_main_queue(),^{
    if(![owner isEqualToString:[self currentAlertOwner]])return;
    if(!granted||error){[self alertLine:@"Off · Check Settings"];return;}
    self->alertOwner=owner;
    [NSUserDefaults.standardUserDefaults setObject:owner forKey:@"wp.episodeAlerts.owner"];
    [self updateEpisodeAlerts];
   });
  }];
 }]];
 [self presentViewController:dialog animated:YES completion:nil];
}
- (void)applyEpisodePlan:(NSArray *)items partial:(BOOL)partial version:(NSInteger)epoch {
 UNUserNotificationCenter *center=UNUserNotificationCenter.currentNotificationCenter;
 [center getPendingNotificationRequestsWithCompletionHandler:^(NSArray<UNNotificationRequest *> *old){
  dispatch_async(dispatch_get_main_queue(),^{
   if(epoch!=self->alertEpoch)return;
   NSMutableSet *remove=[NSMutableSet set];
   for(UNNotificationRequest *row in old)if([row.identifier hasPrefix:@"episode."])[remove addObject:row.identifier];
   NSMutableArray *requests=[NSMutableArray array];
   for(NSDictionary *item in items){
    if(![item isKindOfClass:NSDictionary.class]||![item[@"at"] isKindOfClass:NSNumber.class]||![item[@"id"] isKindOfClass:NSString.class]||![item[@"title"] isKindOfClass:NSString.class]||![item[@"body"] isKindOfClass:NSString.class])continue;
    NSTimeInterval delta=[item[@"at"] doubleValue]/1000.0-NSDate.date.timeIntervalSince1970;
    if(delta<1||delta>61*86400)continue;
    NSString *key=[@"episode." stringByAppendingString:item[@"id"]];
    [remove removeObject:key];
    UNMutableNotificationContent *content=[UNMutableNotificationContent new];
    content.title=item[@"title"];content.body=item[@"body"];
    content.sound=UNNotificationSound.defaultSound;
    content.threadIdentifier=@"watchpath-episodes";
    UNTimeIntervalNotificationTrigger *trigger=[UNTimeIntervalNotificationTrigger triggerWithTimeInterval:delta repeats:NO];
    [requests addObject:[UNNotificationRequest requestWithIdentifier:key content:content trigger:trigger]];
    if(requests.count>=60)break;
   }
   if(!partial&&remove.count)[center removePendingNotificationRequestsWithIdentifiers:remove.allObjects];
   [self alertLine:partial?@"On · Partial schedule":(requests.count?[NSString stringWithFormat:@"On · %lu planned",(unsigned long)requests.count]:@"On")];
   if(partial)self->lastAlertCheck=NSDate.date.timeIntervalSince1970-3300;
   for(UNNotificationRequest *r in requests){
    [center addNotificationRequest:r withCompletionHandler:^(NSError *err){
     if(err)dispatch_async(dispatch_get_main_queue(),^{if(epoch==self->alertEpoch)[self alertLine:@"On · Check Settings"];});
    }];
   }
  });
 }];
}
- (void)updateEpisodeAlerts {
 if(!launched||!alertOwner)return;
 if(![alertOwner isEqualToString:[self currentAlertOwner]]){[self stopEpisodeAlerts];return;}
 NSString *snapshot=[[js[@"alertLibrary"] callWithArguments:@[NSTimeZone.localTimeZone.name]] toString];
 NSTimeInterval now=NSDate.date.timeIntervalSince1970;
 if([alertSnapshot isEqualToString:snapshot]&&now>=lastAlertCheck&&now-lastAlertCheck<3600)return;
 NSUserDefaults *prefs=NSUserDefaults.standardUserDefaults;
 if(![[prefs stringForKey:@"wp.episodeAlerts.input"] isEqualToString:snapshot]){
  [UNUserNotificationCenter.currentNotificationCenter removeAllPendingNotificationRequests];
  [prefs setObject:snapshot forKey:@"wp.episodeAlerts.input"];
 }
 lastAlertCheck=now;alertSnapshot=[snapshot copy];NSInteger epoch=++alertEpoch;
 [self alertLine:@"On · Updating"];
 [UNUserNotificationCenter.currentNotificationCenter getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings){
  if(settings.authorizationStatus==UNAuthorizationStatusDenied){
   dispatch_async(dispatch_get_main_queue(),^{if(epoch==self->alertEpoch){[self stopEpisodeAlerts];[self alertLine:@"Off · Check Settings"];}});
   return;
  }
  NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:[NSURL URLWithString:@"https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-alerts"]];
  request.timeoutInterval=55;request.HTTPMethod=@"POST";request.HTTPBody=[snapshot dataUsingEncoding:NSUTF8StringEncoding];
  [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
  [request setValue:@"sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR" forHTTPHeaderField:@"apikey"];
  [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
   id result=nil;
   if(!error&&data.length&&data.length<150000&&[response.URL isEqual:request.URL]&&[(NSHTTPURLResponse *)response statusCode]==200)
    result=[NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
   dispatch_async(dispatch_get_main_queue(),^{
    if(epoch!=self->alertEpoch)return;
    if(![result isKindOfClass:NSDictionary.class]||![result[@"items"] isKindOfClass:NSArray.class]){
     self->lastAlertCheck=NSDate.date.timeIntervalSince1970-3300;
     [self alertLine:@"On · Retry pending"];return;
    }
    [self applyEpisodePlan:result[@"items"] partial:[result[@"partial"] boolValue] version:epoch];
   });
  }] resume];
 }];
}
- (void)fetchInbox:(BOOL)force {
 if(!launched)return;
 NSString *body=[[self run:@"inboxRequest"] toString];
 NSString *identity=[NSString stringWithFormat:@"%@|%@",[[self run:@"accountOwner"] toString],body];
 BOOL reset=![identity isEqualToString:inboxLibrary];
 NSTimeInterval now=NSDate.date.timeIntervalSince1970;
 if(!force&&!reset&&now>=lastInbox&&now-lastInbox<300)return;
 lastInbox=now;inboxLibrary=identity;
 NSInteger epoch=++inboxEpoch;
 [js[@"updateInbox"] callWithArguments:@[@"",@(reset)]];
 NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:[NSURL URLWithString:@"https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-alerts"]];
 request.HTTPMethod=@"POST";request.timeoutInterval=55;
 request.HTTPBody=[body dataUsingEncoding:NSUTF8StringEncoding];
 [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
 [request setValue:@"sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR" forHTTPHeaderField:@"apikey"];
 __weak WatchPathController *weakSelf=self;
 [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
  NSString *json=nil;
  if(!error&&data.length&&data.length<=3000000&&[response.URL isEqual:request.URL]&&[(NSHTTPURLResponse *)response statusCode]==200)
   json=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  dispatch_async(dispatch_get_main_queue(),^{
   WatchPathController *c=weakSelf;
   if(!c||epoch!=c->inboxEpoch)return;
   [c->js[@"updateInbox"] callWithArguments:@[json?:@"error",@NO]];
   if(!json)c->lastInbox=NSDate.date.timeIntervalSince1970-240;
   [c draw:0];
  });
 }] resume];
}
- (void)episodeTap {
 if(!launched||self.presentedViewController)return;
 if(![NSUserDefaults.standardUserDefaults boolForKey:@"wp.episodeTap"])return;
 [NSUserDefaults.standardUserDefaults removeObjectForKey:@"wp.episodeTap"];
 [self removePage];
 [self run:@"openInbox"];[self fetchInbox:YES];[self draw:1];
}
- (void)receivedEpisodeTap:(NSNotification *)note {[self episodeTap];}
- (void)clearNoticeUndo {
 [noticeUndo removeFromSuperview];
 noticeUndo=nil;
}
- (void)deleteNotice:(NSString *)key {
 if([[js[@"deleteNotice"] callWithArguments:@[key]] toBool])[self showNoticeUndo:@[key]];
}
- (void)showNoticeUndo:(NSArray<NSString *> *)keys {
 if(!keys.count)return;
 NSString *account=[[self run:@"accountOwner"] toString];
 NSString *undoTitle=keys.count==1?@"Notification deleted":[NSString stringWithFormat:@"%lu notifications cleared",(unsigned long)keys.count];
 [self clearNoticeUndo];
 __weak WatchPathController *weakSelf=self;
 UIAction *undo=[UIAction actionWithTitle:[undoTitle stringByAppendingString:@"    •    Undo"] image:[UIImage systemImageNamed:@"arrow.uturn.backward"] identifier:nil handler:^(UIAction *action){
  WatchPathController *c=weakSelf;
  if(!c)return;
  [c clearNoticeUndo];
  [c->js[@"undoNoticeDeletion"] callWithArguments:@[keys,account]];
  [c refresh:0];
 }];
 noticeUndo=[UIButton buttonWithType:UIButtonTypeSystem primaryAction:undo];
 noticeUndo.frame=box(16,CGRectGetMaxY(scroll.frame)-56,lastWidth-32,48);
 noticeUndo.layer.cornerRadius=14;
 noticeUndo.backgroundColor=rgb(0x303947);
 noticeUndo.tintColor=rgb(0xc1fa65);
 noticeUndo.titleLabel.font=[UIFont boldSystemFontOfSize:15];
 noticeUndo.titleLabel.adjustsFontSizeToFitWidth=YES;
 noticeUndo.titleLabel.minimumScaleFactor=0.75;
 [self.view addSubview:noticeUndo];
 [self refresh:0];
 UIAccessibilityPostNotification(UIAccessibilityAnnouncementNotification,[undoTitle stringByAppendingString:@". Undo available."]);
 __weak UIButton *button=noticeUndo;
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,8*NSEC_PER_SEC),dispatch_get_main_queue(),^{
  WatchPathController *c=weakSelf;
  if(c && button && c->noticeUndo==button){[c clearNoticeUndo];[c draw:0];}
 });
}
- (void)refresh:(BOOL)top {
 [self persist];[self fetchInbox:NO];[self updateEpisodeAlerts];[self draw:top];if([[self run:@"dirty"] toBool])[self sync];
}
- (void)press:(UIButton*)b {
 NSInteger t=b.tag;
 if(t==-5){[self launchTracker];return;}
 if(t==-6){[self checkConnection];return;}
 if(t==-4){[self stopAuth];return;}
 if(t<0){[js[@"tab"] callWithArguments:@[@(-1-t)]];[self draw:1];return;}
 NSString *a=[[js[@"act"] callWithArguments:@[@(t)]] toString];
 if([a isEqual:@"downloads"]){[self showOfflineLibrary];return;}
 if(page&&![a hasPrefix:@"catalog:"]&&![a isEqual:@"connect"]){
  [self removePage];
  if([a isEqual:@"backToApp"]){[self draw:NO];return;}
 }
 if([a isEqualToString:@"clearNotices"]){[self showNoticeUndo:[[self run:@"clearNotices"] toArray]];return;}
 if([a isEqualToString:@"inbox"]||[a isEqualToString:@"inboxRefresh"]){[self fetchInbox:[a isEqualToString:@"inboxRefresh"]];[self draw:1];return;}
 if([a hasPrefix:@"through:"]){
  NSString *film=[a substringFromIndex:8];
  UIAlertController *dialog=[UIAlertController alertControllerWithTitle:@"Mark watched through episode" message:@"Enter the last episode you finished. All earlier episodes in this title will be marked watched." preferredStyle:UIAlertControllerStyleAlert];
  [dialog addTextFieldWithConfigurationHandler:^(UITextField *field){field.placeholder=@"Episode number";field.keyboardType=UIKeyboardTypeNumberPad;}];
  UITextField *input=dialog.textFields.firstObject;
  [dialog addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
  [dialog addAction:[UIAlertAction actionWithTitle:@"Mark watched" style:UIAlertActionStyleDefault handler:^(UIAlertAction *action){
   if([[self->js[@"throughEpisode"] callWithArguments:@[film,input.text?:@""]] toBool])[self refresh:0];
   else [self explain:@"Enter an episode number listed for this title."];
  }]];
  [self presentViewController:dialog animated:YES completion:nil];return;
 }
 if([a hasPrefix:@"episode:"]){[self refresh:0];[self openCatalogKind:a];return;}
 if([a isEqualToString:@"alerts"]){[self showEpisodeSettings];return;}
 if([a isEqualToString:@"catalog"]||[a isEqualToString:@"catalog-saved"]||[a hasPrefix:@"catalog:"]){
  NSString *kind=[a hasPrefix:@"catalog:"]?[a substringFromIndex:8]:([a isEqualToString:@"catalog"]?@"movie":@"saved");
  [self openCatalogKind:kind];return;
 }

 if([a hasPrefix:@"play:"]){
  NSString *film=[a substringFromIndex:5];
  JSValue *data=[js[@"playback"] callWithArguments:@[film]];
  if(!data.isString||self.presentedViewController)return;
  WPPlayer *player=[WPPlayer new];
  player.downloads=[self downloadHook:player film:film];
  player.modalPresentationStyle=UIModalPresentationFullScreen;
  player.payload=data.toString;
  NSString *resource=[film hasPrefix:@"lib-"]?[[film componentsSeparatedByString:@"-season-"] firstObject]:film;
  NSString *posterPath=[NSBundle.mainBundle pathForResource:resource ofType:@"webp" inDirectory:@"Posters"];
  if(posterPath){
   NSData *art=[NSData dataWithContentsOfFile:posterPath];
   NSMutableDictionary *payload=[NSJSONSerialization JSONObjectWithData:[player.payload dataUsingEncoding:NSUTF8StringEncoding] options:NSJSONReadingMutableContainers error:nil];
   if(payload&&art.length&&art.length<1000000&&[payload[@"series"] boolValue]){
    payload[@"art"]=[@"data:image/webp;base64," stringByAppendingString:[art base64EncodedStringWithOptions:0]];
    player.payload=[[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:payload options:0 error:nil] encoding:NSUTF8StringEncoding];
   }
  }
  __weak WatchPathController *weakSelf=self;
  __weak WPPlayer *weakPlayer=player;
  NSString *playerOwner=[[self run:@"accountOwner"] toString];
  player.finished=^(id update){
   WatchPathController *c=weakSelf;
   if(!c)return;
   if([update isKindOfClass:NSDictionary.class]){
    NSDictionary *info=update;
    if([info[@"request"] isKindOfClass:NSNumber.class]&&[info[@"value"] isKindOfClass:NSDictionary.class]){
     NSDictionary *payload=info[@"value"];
     if(![@[@"family-enter",@"family-watch"] containsObject:payload[@"op"]])return;
     void (^reply)(NSDictionary *)=^(NSDictionary *answer){
      [weakPlayer.player callAsyncJavaScript:@"window.watchReply(number,result)" arguments:@{@"number":info[@"request"],@"result":answer} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
     };
     if(!playerOwner.length||!c->ready||![c->auth.URL.absoluteString isEqualToString:endpoint]||![playerOwner isEqualToString:[[c run:@"accountOwner"] toString]]){reply(@{@"status":@"offline"});return;}
     [c->auth callAsyncJavaScript:@"return await window.wpAccount.tools(payload,owner)" arguments:@{@"payload":payload,@"owner":playerOwner} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id res,NSError *error){
      reply(!error&&[res isKindOfClass:NSDictionary.class]?res:@{@"status":@"offline"});
     }];
     return;
    }
    if([info[@"delay"] isKindOfClass:NSNumber.class]){
     [c->js[@"catalogWrite"] callWithArguments:@[@"delay",[info[@"delay"] stringValue]]];[c persist];[c sync];return;
    }
    if([info[@"seconds"] isKindOfClass:NSNumber.class]&&[info[@"index"] isKindOfClass:NSNumber.class]){
     [c->js[@"savePosition"] callWithArguments:@[film,info[@"index"],info[@"seconds"],info[@"length"]?:@0,info[@"elapsed"]?:@0]];
     [c persist];
    }
    if([info[@"exit"] isEqual:@YES])[c draw:0];
    if([info[@"flush"] isEqual:@YES]&&[[c run:@"dirty"] toBool])[c sync];
    return;
   }
   if(![update isKindOfClass:NSNumber.class])return;
   [c->js[@"finishVideo"] callWithArguments:@[film,update]];
   [c refresh:0];
  };
  [self presentViewController:player animated:YES completion:nil];return;
 }
 if([a isEqualToString:@"logout"]){
  UIAlertController *dialog=[UIAlertController alertControllerWithTitle:@"Sign out of WatchPath?" message:@"Your synced progress will stay in your account." preferredStyle:1];
  [dialog addAction:[UIAlertAction actionWithTitle:@"Cancel" style:1 handler:0]];
  [dialog addAction:[UIAlertAction actionWithTitle:@"Sign out" style:2 handler:^(UIAlertAction *action){[self confirmLogout];}]];
  [self presentViewController:dialog animated:1 completion:0];return;
 }
 if([a isEqualToString:@"connect"]){if(ready)[self sync];else [self connect:1];return;}
 if([a hasPrefix:@"https://"]){[[UIApplication sharedApplication] openURL:[NSURL URLWithString:a] options:[NSDictionary dictionary] completionHandler:0];return;}
 if([a isEqualToString:@"search"]||[a isEqualToString:@"confirm"]){
  BOOL search=[a isEqualToString:@"search"];
  UIAlertController *dialog=[UIAlertController alertControllerWithTitle:search?@"Search":@"Change watch progress?" message:search?@"Leave blank to show all titles.":@"Confirm this change. It will also sync to your other devices." preferredStyle:1];
  if(search)[dialog addTextFieldWithConfigurationHandler:^(UITextField *field){field.placeholder=@"Title";}];
  UITextField *input=dialog.textFields.firstObject;
  [dialog addAction:[UIAlertAction actionWithTitle:@"Cancel" style:1 handler:0]];
  [dialog addAction:[UIAlertAction actionWithTitle:search?@"Search":@"Confirm" style:search?0:2 handler:^(UIAlertAction *action){
   if(search)[self->js[@"input"] callWithArguments:@[input.text?:@""]];else [self run:@"confirmAction"];
   [self refresh:search];
  }]];
  [self presentViewController:dialog animated:1 completion:0];return;
 }
 [self refresh:[a isEqualToString:@"top"]];
}
- (void)confirmLogout {
  if(working||[[self run:@"dirty"] toBool]){[self explain:@"Sync pending changes before signing out."];return;}
  if(![auth.URL.absoluteString isEqualToString:endpoint]){[self connect:1];return;}
  [self stopAuth];
  [auth callAsyncJavaScript:@"window.wpAccount.logout();return true" arguments:[NSDictionary dictionary] inFrame:0 inContentWorld:[WKContentWorld pageWorld] completionHandler:^(id value,NSError *error){
   if(error){[self explain:@"Reconnect and try signing out again."];return;}
   [self run:@"leaveAccount"];[self refresh:1];
  }];return;
 }

- (ASPresentationAnchor)presentationAnchorForWebAuthenticationSession:(ASWebAuthenticationSession*)session {
 return self.view.window;
}
- (void)finishProvider:(NSString*)callback {
 oauth=0;handingOff=0;
 if(!loading||![auth.URL.absoluteString isEqualToString:endpoint])return;
 [auth callAsyncJavaScript:@"await window.watchpathCallback(callback);return true" arguments:@{@"callback":callback} inFrame:0 inContentWorld:[WKContentWorld pageWorld] completionHandler:^(id result,NSError *error){
  if(error)[self explain:@"Could not complete sign-in. Please try again."];
  else [self probe:0];
 }];
}
- (void)webView:(WKWebView*)web decidePolicyForNavigationAction:(WKNavigationAction*)action decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
 NSURL *url=action.request.URL;
 if([url.absoluteString isEqualToString:endpoint]){decision(1);return;}
 if(!visible||!loading||oauth||![web.URL.absoluteString isEqualToString:endpoint]||![url.absoluteString hasPrefix:@"https://apyhjqyeltqkddwlwyfg.supabase.co/auth/v1/authorize?"]){decision(0);return;}
 // Cancelling the web view navigation is intentional when opening system sign-in.
 handingOff=1;
 decision(0);
 NSInteger epoch=generation;
 __weak WatchPathController *weakSelf=self;
 oauth=[[ASWebAuthenticationSession alloc] initWithURL:url callbackURLScheme:@"watchpath" completionHandler:^(NSURL *callback,NSError *error){
  WatchPathController *controller=weakSelf;
  if(controller&&controller->generation==epoch)[controller finishProvider:callback.absoluteString?:@""];
 }];
 oauth.presentationContextProvider=self;
 oauth.prefersEphemeralWebBrowserSession=1;
 if(![oauth start])[self finishProvider:@""];
}
- (void)signInVisible:(BOOL)show {
 visible=show;checkLogin.hidden=!show;auth.hidden=!show;cancel.hidden=!show;scroll.hidden=show||watching;tabs.hidden=show;page.view.hidden=show;
}
- (void)loadAccount {
 [auth loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:endpoint] cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:30]];
}
- (void)connect:(BOOL)user {
 if(loading){if(user)[self signInVisible:1];return;}
 if(!auth){
  [self step:@"Preparing account connection"];
  @try {
   auth=[[WKWebView alloc] initWithFrame:box(0,0,1,1) configuration:[WKWebViewConfiguration new]];
   auth.navigationDelegate=self;auth.hidden=1;[self.view addSubview:auth];[self layoutTracker];
  } @catch(...){[self problem:@"Unable to complete this step"];return;}
  [self step:@""];
 }
 generation++;retriedLoad=handingOff=0;loading=1;ready=working=probing=0;
 [self signInVisible:user];
 [self loadAccount];
}
- (void)explain:(NSString*)reason {
 if(self.presentedViewController)return;
 UIAlertController *dialog=[UIAlertController alertControllerWithTitle:@"WatchPath sync" message:reason preferredStyle:1];
 [dialog addAction:[UIAlertAction actionWithTitle:@"OK" style:0 handler:0]];
 [self presentViewController:dialog animated:1 completion:0];
}
- (void)stopAuth {
 generation++;[oauth cancel];oauth=0;attempt++;loading=ready=working=probing=0;[auth stopLoading];
 [self signInVisible:0];[js[@"disconnected"] callWithArguments:@[@"Sign in"]];[self draw:0];
}
- (void)failSync:(NSString*)code {
 BOOL show=visible;
 [self stopAuth];
 [js[@"disconnected"] callWithArguments:@[@"Retry sync"]];[self draw:0];
 if(show||![code isEqualToString:@"AUTH"])[self explain:[@"Your local changes are saved. Connection status: " stringByAppendingString:code]];
}
- (void)navigationError:(NSError*)e {
 if(e.code==-999||!loading)return;
 if(e.code==102 && [e.domain isEqualToString:@"WebKitErrorDomain"]){
  if(handingOff || oauth)return;
  if(!retriedLoad){
   retriedLoad=1;
   [self loadAccount];
   return;
  }
 }
 if([e.domain isEqualToString:NSURLErrorDomain] && e.code<=-1200 && e.code>=-1206){
  [self failSync:[NSString stringWithFormat:@"Could not establish a secure connection to getwatchpath.com (%ld).",(long)e.code]];
  return;
 }
 [self failSync:[NSString stringWithFormat:@"Page load %@ %ld",e.domain,(long)e.code]];
}
- (void)webView:(WKWebView*)w didFailNavigation:(WKNavigation*)nav withError:(NSError*)err {[self navigationError:err];}
- (void)webView:(WKWebView*)w didFailProvisionalNavigation:(WKNavigation*)nav withError:(NSError*)err {[self navigationError:err];}
- (void)webViewWebContentProcessDidTerminate:(WKWebView*)w {if(loading||ready)[self failSync:@"Sign-in page stopped"];}
- (void)webView:(WKWebView*)w didStartProvisionalNavigation:(WKNavigation*)nav {
 if(loading){generation++;probing=0;}
}
- (void)webView:(WKWebView*)w didFinishNavigation:(WKNavigation*)nav {
 if(loading)[self probe:0];
}
- (void)checkConnection {
 if(working)return;
 if(!loading)return;
 if([auth.URL.absoluteString isEqualToString:endpoint])[self probe:1];
 else [self loadAccount];
}
- (void)probe:(BOOL)manual {
 if(probing||!loading||working||auth.loading)return;
 if(![auth.URL.absoluteString isEqualToString:endpoint]){
  if(!visible)[self failSync:@"AUTH"];
  return;
 }
 NSInteger epoch=generation;probing=1;
 [auth callAsyncJavaScript:@"return location.origin==='https://getwatchpath.com' && !!document.getElementById('phone-ready') ? 'ready' : 'waiting'" arguments:[NSDictionary dictionary] inFrame:0 inContentWorld:[WKContentWorld pageWorld] completionHandler:^(id value,NSError *error){
  if(epoch!=self->generation)return;
  self->probing=0;
  if(error){if(!self->auth.loading)[self failSync:[NSString stringWithFormat:@"Sign-in check %ld",(long)error.code]];return;}
  if(![value isEqualToString:@"ready"]){
   if(!self->visible)[self failSync:@"AUTH"];
   else if(manual)[self explain:@"Finish signing in below first."];
   return;
  }
  self->loading=0;self->ready=1;self->initialPull=1;
  [self sync];
 }];
}
- (void)sync {
 if(loading){[self probe:0];return;}
 if(!ready)return;if(working){syncAgain=YES;return;}syncAgain=NO;
 if(![auth.URL.absoluteString isEqualToString:endpoint]){[self failSync:@"AUTH"];return;}
 NSString *payload=[[self run:@"begin"] toString];if(!payload.length)return;
 working=1;NSInteger epoch=generation,seq=++attempt;
 NSString *request=readFile(@"Sync",@"js");
 if(!request.length){[self failSync:@"Missing sync module"];return;}
 [auth callAsyncJavaScript:request arguments:@{@"owner":[[self run:@"accountOwner"] toString],@"body":payload,@"initial":@(initialPull?1L:0L)} inFrame:0 inContentWorld:[WKContentWorld pageWorld] completionHandler:^(id result,NSError *error){
  if(epoch!=self->generation||seq!=self->attempt)return;
  self->working=0;
  if(error){[self failSync:[NSString stringWithFormat:@"WebKit %ld",(long)error.code]];return;}
  if(![result hasPrefix:@"{"]){[self failSync:result?:@"Empty response"];return;}
  BOOL changed=[[self->js[@"finish"] callWithArguments:@[result]] toBool];
  if(![[self run:@"connected"] toBool]){[self failSync:@"Invalid progress data"];return;}
  [self persist];
  BOOL pending=[[self run:@"dirty"] toBool];
  if(changed||self->initialPull){[self fetchInbox:NO];[self updateEpisodeAlerts];}
  if(self->initialPull)[self signInVisible:0];
  if(changed||![payload isEqualToString:@"{}"]||self->initialPull)[self draw:0];
  self->initialPull=0;
  if(pending&&(self->syncAgain||[payload isEqualToString:@"{}"]))[self sync];
 }];
}

@end
@interface AppDelegate : UIResponder <UIApplicationDelegate,UNUserNotificationCenterDelegate>
@end
@implementation AppDelegate
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
 WPClearInterruptedTransfers();
 WPBackground.shared.prepare=^(WPPending *entry){[WPTransfer prepareBackgroundFile:entry];};
 [WPBackground.shared connect];
 UNUserNotificationCenter.currentNotificationCenter.delegate=self;return YES;
}
- (void)application:(UIApplication*)app handleEventsForBackgroundURLSession:(NSString*)identifier completionHandler:(void (^)(void))done {
 if(![identifier isEqual:WPBackgroundID]){done();return;}
 WPBackground.shared.eventsDone=done;
 [WPBackground.shared connect];
}
- (void)userNotificationCenter:(UNUserNotificationCenter *)center willPresentNotification:(UNNotification *)notification withCompletionHandler:(void (^)(UNNotificationPresentationOptions))done {
 done(UNNotificationPresentationOptionBanner|UNNotificationPresentationOptionList|UNNotificationPresentationOptionSound);
}
- (void)userNotificationCenter:(UNUserNotificationCenter *)center didReceiveNotificationResponse:(UNNotificationResponse *)response withCompletionHandler:(void (^)(void))done {
 if([response.notification.request.identifier hasPrefix:@"episode."]){
  [NSUserDefaults.standardUserDefaults setBool:YES forKey:@"wp.episodeTap"];
  dispatch_async(dispatch_get_main_queue(),^{[NSNotificationCenter.defaultCenter postNotificationName:@"wp.episodeTap" object:nil];});
 }
 done();
}
@end
@interface WatchPathSceneDelegate : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@end
@implementation WatchPathSceneDelegate
- (void)sceneDidBecomeActive:(UIScene*)scene {[WPBackground.shared activate];}
- (void)sceneWillResignActive:(UIScene*)scene {WPBackground.shared.foreground=NO;}
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
 if(options.notificationResponse)[NSUserDefaults.standardUserDefaults setBool:YES forKey:@"wp.episodeTap"];
 self.window=[[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
 self.window.rootViewController=[WatchPathController new];
 [self.window makeKeyAndVisible];
}
@end
int main(int argc,char **argv){
 @autoreleasepool {return UIApplicationMain(argc,argv,0,@"AppDelegate");}
}
