package com.aziz.freetv;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

/**
 * v0.4: native Media3 ExoPlayer playback for direct media only —
 * Archive.org MP4s, Blender open movies, and the user's own direct
 * MP4 / HLS (.m3u8) / DASH (.mpd) links. YouTube never comes here;
 * it stays on the official embed player inside the WebView.
 */
@UnstableApi
public class PlayerActivity extends Activity {
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_TITLE = "title";

    private PlayerView playerView;
    private ExoPlayer player;
    private TextView titleView;
    private String url;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable hideTitle = new Runnable() {
        @Override public void run() { if (titleView != null) titleView.setVisibility(View.GONE); }
    };

    private static String mimeTypeFor(String url) {
        if (url == null) return null;
        String u = url.toLowerCase();
        int cut = u.indexOf('?');
        if (cut >= 0) u = u.substring(0, cut);
        cut = u.indexOf('#');
        if (cut >= 0) u = u.substring(0, cut);
        if (u.endsWith(".m3u8")) return MimeTypes.APPLICATION_M3U8;
        if (u.endsWith(".mpd")) return MimeTypes.APPLICATION_MPD;
        return null; // progressive (MP4 etc.) — ExoPlayer infers from the source
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        url = getIntent().getStringExtra(EXTRA_URL);
        String title = getIntent().getStringExtra(EXTRA_TITLE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        playerView = new PlayerView(this);
        playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
        playerView.setUseController(true);
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING);
        root.addView(playerView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        titleView = new TextView(this);
        titleView.setText(title == null ? "" : title);
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(18);
        titleView.setBackgroundColor(0x88000000);
        titleView.setPadding(24, 16, 24, 16);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        tp.gravity = Gravity.TOP;
        root.addView(titleView, tp);

        setContentView(root);
        playerView.requestFocus();

        if (url == null || url.isEmpty()) {
            Toast.makeText(this, "ভিডিওর লিংক পাওয়া যায়নি", Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private void initializePlayer() {
        if (url == null || url.isEmpty()) return;
        player = new ExoPlayer.Builder(this).build();
        playerView.setPlayer(player);
        MediaItem.Builder item = new MediaItem.Builder().setUri(Uri.parse(url));
        String mime = mimeTypeFor(url);
        if (mime != null) item.setMimeType(mime);
        player.setMediaItem(item.build());
        player.addListener(new Player.Listener() {
            @Override
            public void onPlayerError(PlaybackException error) {
                Toast.makeText(PlayerActivity.this,
                        "ভিডিও চালানো যায়নি — লিংক বা ইন্টারনেট সংযোগ দেখুন",
                        Toast.LENGTH_LONG).show();
                finish();
            }
        });
        player.prepare();
        player.setPlayWhenReady(true);
        showTitleBriefly();
    }

    private void releasePlayer() {
        handler.removeCallbacks(hideTitle);
        if (player != null) {
            player.release();
            player = null;
        }
        if (playerView != null) playerView.setPlayer(null);
    }

    private void showTitleBriefly() {
        if (titleView == null) return;
        titleView.setVisibility(View.VISIBLE);
        handler.removeCallbacks(hideTitle);
        handler.postDelayed(hideTitle, 4000);
    }

    @Override
    protected void onStart() {
        super.onStart();
        initializePlayer();
    }

    @Override
    protected void onStop() {
        releasePlayer();
        super.onStop();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN && player != null) {
            showTitleBriefly();
            switch (event.getKeyCode()) {
                case KeyEvent.KEYCODE_DPAD_CENTER:
                case KeyEvent.KEYCODE_ENTER:
                case KeyEvent.KEYCODE_NUMPAD_ENTER:
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                    if (player.isPlaying()) player.pause(); else player.play();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_PLAY:
                    player.play();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_PAUSE:
                    player.pause();
                    return true;
                case KeyEvent.KEYCODE_DPAD_LEFT:
                case KeyEvent.KEYCODE_MEDIA_REWIND:
                    player.seekTo(Math.max(0, player.getCurrentPosition() - 10000));
                    return true;
                case KeyEvent.KEYCODE_DPAD_RIGHT:
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                    player.seekTo(player.getCurrentPosition() + 30000);
                    return true;
                default:
                    break;
            }
        }
        return super.dispatchKeyEvent(event);
    }
    // Back key: default behaviour finishes the activity; onStop releases the player.
}
