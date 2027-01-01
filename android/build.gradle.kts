// Since AGP 9, Kotlin is built into the Android plugin. This line only chooses the Kotlin version.
buildscript {
    dependencies {
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.5.0")
    }
}

plugins {
    id("com.android.application") version "9.5.3" apply false
    id("dev.detekt") version "2.0.0-alpha.8" apply false
}
