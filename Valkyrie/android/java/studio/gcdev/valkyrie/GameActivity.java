package studio.gcdev.valkyrie;

import android.content.pm.ActivityInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import org.libsdl.app.SDLActivity;

/**
 * The game lies on its side and fills the whole screen from the first moment.
 * SDL asks for both once. Dialogs, the keyboard and some phones bring the bars back: hide them again.
 */
public class GameActivity extends SDLActivity {
    private static final int LYING = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            if (barsSeen()) hideBars();
            clock.postDelayed(this, 1500);
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        setRequestedOrientation(LYING);
        super.onCreate(state);
        hideBars();
    }

    /** SDL would follow the rotation lock of the phone. Either landscape side is fine, upright never is. */
    @Override
    public void setOrientationBis(int w, int h, boolean resizable, String hint) {
        setRequestedOrientation(LYING);
    }

    @Override
    protected void onPause() {
        clock.removeCallbacks(watch);
        super.onPause();
    }

    /** Bars the player has pulled out with a finger are not counted: they leave by themselves. */
    private boolean barsSeen() {
        if (Build.VERSION.SDK_INT < 30 || !hasWindowFocus()) return false;
        final WindowInsets insets = getWindow().getDecorView().getRootWindowInsets();
        return insets != null && !insets.isVisible(WindowInsets.Type.ime())
                && (insets.isVisible(WindowInsets.Type.statusBars()) || insets.isVisible(WindowInsets.Type.navigationBars()));
    }

    @Override
    protected void onResume() {
        super.onResume();
        setRequestedOrientation(LYING);
        hideBars();
        clock.removeCallbacks(watch);
        clock.postDelayed(watch, 1500);
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        final Window window = getWindow();
        if (window == null) return;
        window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        final View view = window.getDecorView();
        view.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        window.clearFlags(WindowManager.LayoutParams.FLAG_FORCE_NOT_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            final WindowInsetsController bars = view.getWindowInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        }
    }
}
