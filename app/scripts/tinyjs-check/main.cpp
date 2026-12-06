// Host-side check that generated device code runs in NeopixelCommander's TinyJS.
// Registers the same natives the firmware does (keep in sync with
// NeopixelCommander.h initJs()), executes each file given on the command line and
// prints one line per file: @@RESULT {"file":..., "ok":bool, "limited":bool, "error":..., "calls":[...]}.
// TinyJS itself prints traces to stdout on loop errors, hence the prefix.
// "limited" means the program was still running after MAX_CALLS native calls
// (an endless animation): it parsed and ran, so it counts as ok.
// Usage: tinyjs-check file1.js [file2.js ...]

#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>

#include "TinyJS.h"
#include "TinyJS_Functions.h"
#include "TinyJS_Extras.h"

static std::ostringstream calls;
static int callCount = 0;
static const int MAX_CALLS = 2000; // bounds endless programs
static const char *LIMIT_ERROR = "call limit reached";

static void record(const std::string &entry) {
  if (++callCount > MAX_CALLS) throw new CScriptException(LIMIT_ERROR);
  if (callCount > 1) calls << ",";
  calls << "\"" << entry << "\"";
}

static int arg(CScriptVar *v, const char *name) { return v->getParameter(name)->getInt(); }

static void js_setPixelColor(CScriptVar *v, void *) {
  record("setPixelColor(" + std::to_string(arg(v, "index")) + "," + std::to_string(arg(v, "r")) +
         "," + std::to_string(arg(v, "g")) + "," + std::to_string(arg(v, "b")) + ")");
}
static void js_setColor(CScriptVar *v, void *) {
  record("setColor(" + std::to_string(arg(v, "r")) + "," + std::to_string(arg(v, "g")) + "," +
         std::to_string(arg(v, "b")) + ")");
}
static void js_show(CScriptVar *, void *) { record("show()"); }
static void js_clear(CScriptVar *, void *) { record("clear()"); }
static void js_delay(CScriptVar *v, void *) { record("delay(" + std::to_string(arg(v, "value")) + ")"); }
static void js_random(CScriptVar *v, void *) {
  v->getReturnVar()->setDouble((double)rand() / ((double)RAND_MAX + 1.0));
}

static std::string jsonEscape(const std::string &s) {
  std::string out;
  for (char c : s) {
    if (c == '"' || c == '\\') out += '\\';
    if (c == '\n') { out += "\\n"; continue; }
    out += c;
  }
  return out;
}

int main(int argc, char **argv) {
  int failures = 0;
  for (int i = 1; i < argc; i++) {
    std::ifstream in(argv[i]);
    std::stringstream buf;
    buf << in.rdbuf();
    calls.str("");
    callCount = 0;

    CTinyJS js;
    // Same registrations as NeopixelCommander::initJs()
    registerFunctions(&js);
    registerTinyJsExtras(&js);
    js.addNative("function Math.random()", js_random, nullptr);
    js.addNative("function setPixelColor(index, r, g, b)", js_setPixelColor, nullptr);
    js.addNative("function setColor(r, g, b)", js_setColor, nullptr);
    js.addNative("function setAllPixelColor(r, g, b)", js_setColor, nullptr);
    js.addNative("function show()", js_show, nullptr);
    js.addNative("function clear()", js_clear, nullptr);
    js.addNative("function delay(value)", js_delay, nullptr);

    std::string error;
    bool limited = false;
    try {
      js.execute(buf.str());
    } catch (CScriptException *e) {
      if (e->text.find(LIMIT_ERROR) != std::string::npos) {
        limited = true;
      } else {
        error = e->text;
        failures++;
      }
      delete e;
    }
    printf("@@RESULT {\"file\":\"%s\",\"ok\":%s,\"limited\":%s,\"error\":\"%s\",\"calls\":[%s]}\n",
           jsonEscape(argv[i]).c_str(), error.empty() ? "true" : "false", limited ? "true" : "false",
           jsonEscape(error).c_str(), calls.str().c_str());
  }
  return failures == 0 ? 0 : 1;
}
