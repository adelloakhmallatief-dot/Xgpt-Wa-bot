cmake_minimum_required(VERSION 3.22.1)
project(xgptbridge CXX)

set(NODE_DIR ${CMAKE_SOURCE_DIR}/../../../libnode)

add_library(node SHARED IMPORTED)
set_target_properties(node PROPERTIES IMPORTED_LOCATION ${NODE_DIR}/bin/${ANDROID_ABI}/libnode.so)

add_library(xgptbridge SHARED bridge.cpp)
target_include_directories(xgptbridge PRIVATE ${NODE_DIR}/include/node)
target_compile_features(xgptbridge PRIVATE cxx_std_20)
target_link_libraries(xgptbridge node log)
target_link_options(xgptbridge PRIVATE "-Wl,-z,max-page-size=16384")
