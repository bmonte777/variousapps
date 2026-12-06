plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val ksFile = file("release.jks")
val ksPass: String? = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val ksAlias: String = System.getenv("ANDROID_KEY_ALIAS") ?: "release"
val hasKey = ksFile.exists() && !ksPass.isNullOrEmpty()

android {
    namespace = "com.example.pdfviewer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.example.pdfviewer"
        minSdk = 26
        targetSdk = 35
        // The original build was 1.0 (code 1); GitHub builds count up from there.
        val run = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionCode = 100 + run
        versionName = "1.1.$run"
        // Phones and tablets only (keeps the bundled PDFium small).
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    }

    signingConfigs {
        create("release") {
            if (hasKey) {
                storeFile = ksFile
                storePassword = ksPass
                keyAlias = ksAlias
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ksPass
            }
        }
    }

    buildTypes {
        release {
            signingConfig = if (hasKey) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
    packaging {
        resources {
            excludes += setOf("META-INF/DEPENDENCIES", "META-INF/LICENSE*", "META-INF/NOTICE*")
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Writes the pen marks into the PDF pages themselves (vector, sharp at any zoom)
    implementation("com.tom-roush:pdfbox-android:2.0.27.0")
    // PDFium bundled in the app, so rendering doesn't depend on the system PDF module.
    implementation("io.legere:pdfiumandroid:1.0.35")
}
