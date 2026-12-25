// Minimal declarations for cross compilation. Apple builds use system headers.
typedef _Bool BOOL;
typedef struct CGRect {struct CGPoint {double x,y;} origin; struct CGSize {double width,height;} size;} CGRect;
@class NSString, NSDictionary, UIApplication;
@protocol UIApplicationDelegate
@end
@interface NSObject { Class isa; }
+ (instancetype)alloc;
+ (instancetype)new;
@end
@interface NSURL : NSObject
+ (instancetype)URLWithString:(NSString*)s;
@end
@interface UIColor : NSObject
+ (instancetype)colorWithRed:(double)r green:(double)g blue:(double)b alpha:(double)a;
@end
@interface UIResponder : NSObject
@end
@interface UIView : UIResponder
@property CGRect frame,bounds;
@property(nonatomic,strong) UIColor *backgroundColor;
- (void)addSubview:(UIView*)v;
@end
@interface UIButton : UIView
+ (instancetype)buttonWithType:(long)t;
- (void)setTitle:(NSString*)s forState:(unsigned long)n;
- (void)setTitleColor:(UIColor*)c forState:(unsigned long)n;
- (void)addTarget:(id)t action:(SEL)s forControlEvents:(unsigned long)e;
@end
@interface UIViewController : UIResponder
@property(nonatomic,strong) UIView *view;
@property long modalPresentationStyle;
- (void)viewDidLoad;
- (void)viewDidLayoutSubviews;
- (void)viewDidAppear:(BOOL)b;
- (void)presentViewController:(UIViewController*)c animated:(BOOL)b completion:(void (^)(void))f;
@end
@interface UIScreen : NSObject
+ (instancetype)mainScreen;
@property CGRect bounds;
@end
@interface UIWindow : UIView
- (instancetype)initWithFrame:(CGRect)r;
@property(nonatomic,strong) UIViewController *rootViewController;
- (void)makeKeyAndVisible;
@end
extern int UIApplicationMain(int,char**,NSString*,NSString*);
typedef struct UIEdgeInsets { double top,left,bottom,right; } UIEdgeInsets;
typedef struct CGPoint CGPoint;
typedef struct CGSize CGSize;
typedef long NSInteger;
typedef unsigned long NSUInteger;
@class NSError, NSBundle, CALayer, UIFont, UIImage, UITextField, NSURLRequest, WKWebViewConfiguration, WKContentWorld, WKFrameInfo, WKNavigation, NSTimer;
@protocol WKNavigationDelegate
@end
@interface NSString : NSObject
+ (instancetype)stringWithContentsOfFile:(NSString*)p encoding:(NSUInteger)e error:(NSError**)err;
- (BOOL)isEqualToString:(NSString*)s;
- (BOOL)hasPrefix:(NSString*)s;
@property(readonly) NSUInteger length;
@end
@interface NSNumber : NSObject
+ (NSNumber*)numberWithLong:(long)v;
+ (NSNumber*)numberWithInteger:(NSInteger)v;
@property(readonly) double doubleValue;
@property(readonly) NSInteger integerValue;
@end
@interface NSArray<ObjectType> : NSObject
+ (instancetype)array;
+ (instancetype)arrayWithObjects:(const id[])v count:(NSUInteger)n;
- (ObjectType)objectAtIndexedSubscript:(NSUInteger)i;
@property(readonly) NSUInteger count;
@property(readonly) ObjectType firstObject;
@end
@interface NSDictionary : NSObject
+ (instancetype)dictionary;
+ (instancetype)dictionaryWithObjects:(const id[])v forKeys:(const id[])keys count:(NSUInteger)n;
@end
@interface NSBundle : NSObject
+ (instancetype)mainBundle;
- (NSString*)pathForResource:(NSString*)n ofType:(NSString*)t;
- (NSString*)pathForResource:(NSString*)n ofType:(NSString*)t inDirectory:(NSString*)d;
@end
@interface NSUUID : NSObject
+ (instancetype)UUID;
@property(readonly) NSString *UUIDString;
@end
@interface NSUserDefaults : NSObject
+ (instancetype)standardUserDefaults;
- (NSString*)stringForKey:(NSString*)k;
- (void)setObject:(id)v forKey:(NSString*)k;
@end
@interface NSTimer : NSObject
+ (instancetype)scheduledTimerWithTimeInterval:(double)t repeats:(BOOL)b block:(void(^)(NSTimer*))f;
@end
@interface CALayer : NSObject
@property double cornerRadius;
@end
@interface UIView (Extras)
- (instancetype)initWithFrame:(CGRect)r;
@property BOOL hidden,clipsToBounds,userInteractionEnabled;
@property NSInteger tag,contentMode;
@property(readonly) UIEdgeInsets safeAreaInsets;
@property(readonly) CALayer *layer;
- (void)removeFromSuperview;
@end
@interface UIFont:NSObject
+ (instancetype)systemFontOfSize:(double)s weight:(double)w;
@end
@interface UILabel:UIView
@property(nonatomic,strong) UIFont *font;
@property(nonatomic,strong) NSString *text;
@property(nonatomic,strong) UIColor *textColor;
@property NSInteger numberOfLines,textAlignment;
@property BOOL adjustsFontSizeToFitWidth;
@property double minimumScaleFactor;
@end
@interface UIButton (Extras)
@property(readonly) UILabel *titleLabel;
@end
@interface UIImage:NSObject
+ (instancetype)imageWithContentsOfFile:(NSString*)path;
@end
@interface UIImageView:UIView
@property(nonatomic,strong) UIImage *image;
@end
@interface UIScrollView:UIView
@property CGSize contentSize;
@property CGPoint contentOffset;
@property NSInteger contentInsetAdjustmentBehavior;
@end
@interface UIViewController (Extras)
@property(readonly) UIViewController *presentedViewController;
@end
@interface UIApplication:NSObject
+ (instancetype)sharedApplication;
- (void)openURL:(NSURL*)url options:(NSDictionary*)d completionHandler:(void(^)(BOOL))c;
@end
@interface UITextField:UIView
@property(nonatomic,strong) NSString *text,*placeholder;
@end
@interface UIAlertAction:NSObject
+ (instancetype)actionWithTitle:(NSString*)s style:(NSInteger)n handler:(void(^)(UIAlertAction*))f;
@end
@interface UIAlertController:UIViewController
+ (instancetype)alertControllerWithTitle:(NSString*)s message:(NSString*)m preferredStyle:(NSInteger)n;
- (void)addAction:(UIAlertAction*)a;
- (void)addTextFieldWithConfigurationHandler:(void(^)(UITextField*))f;
@property(readonly) NSArray<UITextField*> *textFields;
@end
@interface JSValue:NSObject
- (JSValue*)callWithArguments:(NSArray*)args;
- (NSString*)toString;
- (NSArray*)toArray;
- (BOOL)toBool;
@end
@interface JSContext:NSObject
- (JSValue*)evaluateScript:(NSString*)s;
- (JSValue*)objectForKeyedSubscript:(id)key;
@end
@interface NSURLRequest:NSObject
+ (instancetype)requestWithURL:(NSURL*)url;
@end
@interface NSURL (Extras)
@property(readonly) NSString *absoluteString;
@end
@interface WKContentWorld:NSObject
+ (instancetype)defaultClientWorld;
+ (instancetype)pageWorld;
@end
@interface WKWebViewConfiguration:NSObject
@end
@interface WKWebView:UIView
- (instancetype)initWithFrame:(CGRect)r configuration:(WKWebViewConfiguration*)c;
@property(nonatomic,weak) id<WKNavigationDelegate> navigationDelegate;
@property(readonly) NSURL *URL;
- (WKNavigation*)loadRequest:(NSURLRequest*)r;
- (void)stopLoading;
- (void)callAsyncJavaScript:(NSString*)s arguments:(NSDictionary*)args inFrame:(WKFrameInfo*)frame inContentWorld:(WKContentWorld*)w completionHandler:(void(^)(id,NSError*))f;
@end

@interface JSContext (Diagnostic)
@property(nonatomic,strong) JSValue *exception;
@end
@interface NSException:NSObject
@property(readonly) NSString *name;
@end
@interface NSString (Diagnostic)
- (NSString*)stringByAppendingString:(NSString*)s;
@end
@protocol UIWindowSceneDelegate
@end
@interface UIScene:NSObject
@end
@interface UIWindowScene:UIScene
@end
@interface UISceneSession:NSObject
@end
@interface UISceneConnectionOptions:NSObject
@end
@interface UIWindow (Scene)
- (instancetype)initWithWindowScene:(UIWindowScene*)scene;
@end
@interface NSError:NSObject
@property(readonly) NSInteger code;
@end
@interface NSString (Auth)
+ (instancetype)stringWithFormat:(NSString*)format,...;
@end
@interface WKWebView (Auth)
@property(readonly,getter=isLoading) BOOL loading;
@end
@protocol ASWebAuthenticationPresentationContextProviding
@end
typedef UIWindow *ASPresentationAnchor;
@interface UIView (AuthWindow)
@property(readonly) UIWindow *window;
@end
@interface ASWebAuthenticationSession:NSObject
- (instancetype)initWithURL:(NSURL*)url callbackURLScheme:(NSString*)scheme completionHandler:(void(^)(NSURL*,NSError*))handler;
@property(nonatomic,weak) id<ASWebAuthenticationPresentationContextProviding> presentationContextProvider;
@property BOOL prefersEphemeralWebBrowserSession;
- (BOOL)start;
- (void)cancel;
@end
typedef NSInteger WKNavigationActionPolicy;
@interface WKNavigationAction:NSObject
@property(readonly) NSURLRequest *request;
@end
@interface NSURLRequest (AuthRequest)
@property(readonly) NSURL *URL;
@end
