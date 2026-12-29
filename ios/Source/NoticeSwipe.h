#pragma once
#include <math.h>

// Distances are in UIKit points. Require a clear horizontal lead over scrolling.
static inline int wpNoticeLeft(double x, double y) {
 return -x > 1.5 * fabs(y);
}
static inline int wpNoticeCommit(double x, double y, double velocityX) {
 return wpNoticeLeft(x,y) && velocityX < 350 &&
        (x <= -72 || (x <= -34 && velocityX <= -650));
}
