plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.monos.mobile"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.monos.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }
    buildTypes { release { isMinifyEnabled = false } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    // L'interfaccia è la stessa del Workspace: la cartella `dist` (npm run build) finisce dentro l'app.
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/www"))
}

val copiaWww = tasks.register<Copy>("copiaWww") {
    from(file("../../../dist")) { exclude("**/*.map", "sw.js") }
    into(layout.buildDirectory.dir("generated/www/www"))
}
tasks.matching { (it.name.startsWith("merge") && it.name.endsWith("Assets")) || it.name.startsWith("lint") || it.name.contains("LintReportModel") || it.name.contains("LintModel") }.configureEach { dependsOn(copiaWww) }

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
