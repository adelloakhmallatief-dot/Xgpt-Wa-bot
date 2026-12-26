plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Mesin Node.js + node_modules dikemas jadi satu zip (aapt membuang file berawalan "_").
val zipNodeProject = tasks.register<Zip>("zipNodeProject") {
    from("nodejs-project")
    archiveFileName.set("nodejs-project.zip")
    destinationDirectory.set(layout.buildDirectory.dir("nodeAssets"))
}
tasks.named("preBuild") { dependsOn(zipNodeProject) }

android {
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("nodeAssets"))
    namespace = "id.xcoder.xgpt"
    compileSdk = 35
    ndkVersion = "27.3.13750724"

    defaultConfig {
        applicationId = "id.xcoder.xgpt"
        minSdk = 26
        targetSdk = 35
        versionCode = 13
        versionName = "1.0.0"
        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
            if (project.hasProperty("emu")) abiFilters += "x86_64" // hanya untuk uji di emulator
        }
        externalNativeBuild { cmake { arguments += "-DANDROID_STL=c++_shared" } }
    }
    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }
    packaging { jniLibs { useLegacyPackaging = true } }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
