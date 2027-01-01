import java.io.File
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Launcher MONOS per il Tab: app nativa separata dall'app mobile (app.monos.mobile), senza WebView e senza Compose,
// pensata per girare anche su tablet con 4 GB di RAM. Risorse (occhi, suoni, font) preparate da `node scripts/launcher_assets.mjs`.
// firma di release: chiave locale sul Mac, fuori dal progetto
val firma = File(System.getProperty("user.home"), ".monos/firma_android.properties")

android {
    namespace = "app.monos.launcher"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.monos.launcher"
        minSdk = 26
        targetSdk = 35
        ndk { abiFilters += listOf("arm64-v8a") }   // il Tab e l'emulatore del Mac sono entrambi arm64: niente x86_64 (9,7 MB in meno)
        versionCode = 9
        versionName = "0.7.1"
    }
    // firma di release: chiave locale sul Mac (fuori dal progetto). Senza il file la build di release resta non firmata.
    if (firma.exists()) {
        val p = Properties().apply { firma.inputStream().use { load(it) } }
        signingConfigs.create("release") {
            storeFile = file(p.getProperty("storeFile")); storePassword = p.getProperty("storePassword")
            keyAlias = p.getProperty("keyAlias"); keyPassword = p.getProperty("keyPassword")
        }
    }
    buildTypes { release {
        isMinifyEnabled = true; isShrinkResources = true
        proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        if (firma.exists()) signingConfig = signingConfigs.getByName("release")
    } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    lint { abortOnError = true; disable += "AppCompatCustomView" }   // l'attività è nativa (non AppCompat): le viste del sistema vanno bene
    sourceSets["main"].java.srcDir("../protocollo/src")   // il linguaggio con l'app MONOS Telefono: un solo file per i due moduli
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("com.google.android.material:material:1.12.0")   // Material 3 (Apache 2.0)
    implementation("com.alphacephei:vosk-android:0.3.47")      // «Ehi MONOS» sul tablet, Apache 2.0
    implementation("net.java.dev.jna:jna:5.13.0@aar")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
