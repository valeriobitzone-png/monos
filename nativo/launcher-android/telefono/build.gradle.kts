import java.io.File
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// MONOS Telefono: la parte che sta sul telefono. Inoltra al Tab (solo via Bluetooth, senza server) notifiche e chiamate,
// e riceve dal Tab le risposte. Senza Compose, senza librerie esterne.
// firma di release: chiave locale sul Mac, fuori dal progetto
val firma = File(System.getProperty("user.home"), ".monos/firma_android.properties")

android {
    namespace = "app.monos.telefono"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.monos.telefono"
        minSdk = 28   // endCall (rifiuta la chiamata) esiste da Android 9
        targetSdk = 35
        versionCode = 3
        versionName = "0.3.0"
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
    lint { abortOnError = true }
    sourceSets["main"].java.srcDir("../protocollo/src")
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("com.google.android.material:material:1.12.0")   // Material 3 (Apache 2.0)
}
