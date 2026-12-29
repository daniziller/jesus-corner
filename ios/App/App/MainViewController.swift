// Tela principal do app de iPhone (pendência SH4).
//
// O Capacitor só encontra sozinho os plugins que vêm de pacotes npm. O
// StoreKitPlugin (StoreKitPlugin.swift, a compra pela App Store) é código
// nosso, dentro do próprio app, e precisa ser registrado à mão — é o que
// esta subclasse faz, assim que a ponte entre o site e o iPhone fica
// pronta. Sem isso, toda chamada de src/billing/subscriptionStore.js ao
// plugin falha com '"StoreKitPlugin" plugin is not implemented on ios'.
//
// Para valer, o Main.storyboard precisa usar esta classe no lugar de
// CAPBridgeViewController, e este arquivo e o StoreKitPlugin.swift precisam
// estar no alvo App do Xcode. Passo a passo em docs/ios-passos-no-xcode.md.
//
// FLAG: escrito sem Xcode à mão (não há Mac na máquina onde foi feito) —
// nunca compilado. Segue o exemplo da documentação do Capacitor para
// plugins dentro do app ("Custom Native iOS Code").
import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(StoreKitPlugin())
        // Versão do app e links que abrem o app (AppInfoPlugin.swift).
        bridge?.registerPluginInstance(AppInfoPlugin())
    }
}
