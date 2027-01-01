package app.monos.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewFeature

/** MONOS per Android: la stessa interfaccia della versione mobile (cartella `dist`), dentro l'app e quindi anche senza rete.
 *  Il collegamento al Mac (chat, voce, programmi) è quello di sempre: indirizzo Tailscale e codice, in Impostazioni → Stessa chat ovunque. */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private var richiestaMicrofono: PermissionRequest? = null
    private var sceltaFile: ValueCallback<Array<Uri>>? = null
    private var dopoMic: (() -> Unit)? = null
    private var voce: VoceNativa? = null
    private val permessoDettatura = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> val f = dopoMic; dopoMic = null; if (ok) f?.invoke() else voce?.let { web.evaluateJavascript("window.__monosVoce&&window.__monosVoce('{\"tipo\":\"errore\",\"codice\":\"permesso\"}')", null) } }

    private val permessoMic = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        richiestaMicrofono?.let { r -> if (ok) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r.deny() }
        richiestaMicrofono = null
    }
    private val fileScelto = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        sceltaFile?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        sceltaFile = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val caricatore = WebViewAssetLoader.Builder()
            .setDomain(DOMINIO)
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this).let { h ->
                WebViewAssetLoader.PathHandler { percorso ->
                    // l'interfaccia sta in assets/www; un percorso sconosciuto riporta alla pagina iniziale
                    val p = if (percorso.isEmpty()) "index.html" else percorso
                    h.handle("www/$p") ?: h.handle("www/index.html")
                }
            })
            .build()
        web = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW   // pagina https dell'app, Mac su http
            settings.allowFileAccess = false
            // il tema lo decide MONOS (chiaro, scuro, come il sistema): niente scurimento automatico di Android sopra il tema chiaro
            if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false)
            if (Build.VERSION.SDK_INT >= 29) isForceDarkAllowed = false
            // Nothing OS («Tema scuro extra») accende il «dark mode automatico» di Chromium dentro la WebView: va spento in tutti i modi che offre
            @Suppress("DEPRECATION") if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) WebSettingsCompat.setForceDark(settings, WebSettingsCompat.FORCE_DARK_OFF)
            @Suppress("DEPRECATION") if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK_STRATEGY)) WebSettingsCompat.setForceDarkStrategy(settings, WebSettingsCompat.DARK_STRATEGY_WEB_THEME_DARKENING_ONLY)
            @Suppress("DEPRECATION") if (Build.VERSION.SDK_INT in 29..32) settings.forceDark = WebSettings.FORCE_DARK_OFF
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? = caricatore.shouldInterceptRequest(r.url)
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                    if (r.url.host == DOMINIO) return false
                    startActivity(Intent(Intent.ACTION_VIEW, r.url)); return true   // i siti esterni si aprono nel browser
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(r: PermissionRequest) {
                    if (!r.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { r.deny(); return }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    else { richiestaMicrofono = r; permessoMic.launch(Manifest.permission.RECORD_AUDIO) }
                }
                override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                    sceltaFile?.onReceiveValue(null); sceltaFile = cb
                    return try { fileScelto.launch(p.createIntent()); true } catch (e: Exception) { sceltaFile = null; false }
                }
            }
        }
        voce = VoceNativa(this, web) { vai -> if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) vai() else { dopoMic = vai; permessoDettatura.launch(Manifest.permission.RECORD_AUDIO) } }
        web.addJavascriptInterface(voce!!, "MonosVoce")
        setContentView(web)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() } }
        })
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(paginaDa(intent))
    }

    /** Il QR del Mac è monos://collega?c=…: la pagina riceve il codice e si collega da sola. */
    private fun paginaDa(i: Intent?): String {
        val c = i?.data?.takeIf { it.scheme == "monos" && it.host == "collega" }?.getQueryParameter("c")
        return if (c.isNullOrEmpty()) "https://$DOMINIO/index.html" else "https://$DOMINIO/index.html?collega=" + Uri.encode(c)
    }

    override fun onNewIntent(i: Intent) { super.onNewIntent(i); setIntent(i); if (i.data?.scheme == "monos") web.loadUrl(paginaDa(i)) }

    override fun onDestroy() { voce?.chiudi(); super.onDestroy() }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }

    companion object { const val DOMINIO = "appassets.androidplatform.net" }
}
