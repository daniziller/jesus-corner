// Plugin de dentro do app (registrado em MainViewController.swift), com duas
// coisas que o site embutido não consegue saber sozinho:
//
// - getInfo: a versão e o build deste app, os mesmos da App Store. O Perfil
//   mostra esse número (src/native/appInfo.js).
// - "linkOpened": o endereço que abriu o app — um convite de amigo, pelo link
//   do site (https://app.jesuscorner.app/d/nome, Associated Domains em
//   App.entitlements) ou pelo botão "Abrir no app" da página do convite
//   (jesuscorner://d/nome). O aviso fica guardado até o site ouvir
//   (retainUntilConsumed): com o app fechado, o link chega antes de a tela
//   terminar de carregar. Quem decide o que fazer com o endereço é
//   src/friends/friendLinkMath.js.
//
// FLAG: escrito sem Xcode à mão, nunca compilado. Segue o mesmo desenho do
// StoreKitPlugin.swift e do plugin oficial @capacitor/app.
import Foundation
import Capacitor

@objc(AppInfoPlugin)
public class AppInfoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppInfoPlugin"
    public let jsName = "AppInfoPlugin"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getInfo", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(handleLink(notification:)), name: .capacitorOpenURL, object: nil)
        center.addObserver(self, selector: #selector(handleLink(notification:)), name: .capacitorOpenUniversalLink, object: nil)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc func getInfo(_ call: CAPPluginCall) {
        let info = Bundle.main.infoDictionary
        call.resolve([
            "version": info?["CFBundleShortVersionString"] as? String ?? "",
            "build": info?["CFBundleVersion"] as? String ?? "",
        ])
    }

    @objc func handleLink(notification: Notification) {
        guard let object = notification.object as? [String: Any],
              let url = object["url"] as? URL else {
            return
        }
        notifyListeners("linkOpened", data: ["url": url.absoluteString], retainUntilConsumed: true)
    }
}
