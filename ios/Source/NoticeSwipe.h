#pragma once
#include <math.h>

// Distances are in UIKit points. Require a clear horizontal lead over scrolling.
static inline int wpNoticeHorizontal(double x, double y) {
 return fabs(x) > 1.5 * fabs(y);
}
static inline int wpNoticeLeft(double x, double y) {
 return x < 0 && wpNoticeHorizontal(x,y);
}
static inline int wpNoticeCommit(double x, double y, double velocityX) {
 return wpNoticeLeft(x,y) && velocityX < 350 &&
        (x <= -72 || (x <= -34 && velocityX <= -650));
}
// Deletion requires the full distance even on a fast flick.
static inline int wpNoticeDelete(double x, double y, double velocityX) {
 return wpNoticeHorizontal(x,y) && x >= 92 && velocityX > -350;
}
