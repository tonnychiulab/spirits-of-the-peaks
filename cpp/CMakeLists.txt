cmake_minimum_required(VERSION 3.18)
project(spirits_core LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(EMSCRIPTEN)
    add_executable(spirits_core
        src/terrain_gen.cpp
        src/bopomofo_trie.cpp
        src/bindings.cpp
    )
    target_include_directories(spirits_core PRIVATE include)
    target_compile_options(spirits_core PRIVATE -O3)
    set_target_properties(spirits_core PROPERTIES
        SUFFIX ".js"
        LINK_FLAGS "-O3 --bind -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,node -sALLOW_MEMORY_GROWTH=1 -sEXPORT_NAME=createSpiritsCore"
    )
else()
    add_executable(spirits_core_tests
        src/terrain_gen.cpp
        src/bopomofo_trie.cpp
        tests/test_core.cpp
    )
    target_include_directories(spirits_core_tests PRIVATE include)
    target_compile_options(spirits_core_tests PRIVATE -O2 -Wall -Wextra)
endif()
