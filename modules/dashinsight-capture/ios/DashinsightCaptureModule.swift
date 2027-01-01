import ExpoModulesCore

public class DashinsightCaptureModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DashinsightCapture")

    Function("isSupported") {
      false
    }

    Function("isCapturing") {
      false
    }

    AsyncFunction("startShare") { () -> Bool in
      throw Exception(name: "E_UNSUPPORTED", description: "iPhone cannot read another app's screen. Import screenshots instead.")
    }

    AsyncFunction("stopShare") {
      false
    }

    AsyncFunction("captureFrame") { () -> [String: String] in
      throw Exception(name: "E_UNSUPPORTED", description: "iPhone cannot read another app's screen. Import screenshots instead.")
    }
  }
}
