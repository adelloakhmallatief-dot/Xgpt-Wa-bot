#include <jni.h>
#include <cstdlib>
#include <string>
#include <vector>
#include "node.h"

// libuv mengharuskan argv berada di memori yang bersebelahan.
extern "C" JNIEXPORT jint JNICALL
Java_id_xcoder_xgpt_NodeBridge_start(JNIEnv *env, jobject, jobjectArray args, jstring home, jstring tmp) {
    const char *h = env->GetStringUTFChars(home, nullptr);
    const char *t = env->GetStringUTFChars(tmp, nullptr);
    setenv("HOME", h, 1);
    setenv("TMPDIR", t, 1);
    env->ReleaseStringUTFChars(home, h);
    env->ReleaseStringUTFChars(tmp, t);

    std::string block;
    std::vector<size_t> offsets;
    jsize argc = env->GetArrayLength(args);
    for (jsize i = 0; i < argc; i++) {
        auto s = (jstring) env->GetObjectArrayElement(args, i);
        const char *c = env->GetStringUTFChars(s, nullptr);
        offsets.push_back(block.size());
        block.append(c);
        block.push_back('\0');
        env->ReleaseStringUTFChars(s, c);
        env->DeleteLocalRef(s);
    }
    std::vector<char *> argv;
    for (size_t o : offsets) argv.push_back(&block[o]);
    argv.push_back(nullptr);
    return node::Start(argc, argv.data());
}
