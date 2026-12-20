// Plugin Capacitor custom pra assinatura via StoreKit 2 — não existe
// plugin oficial da Capacitor pra isso. Espelha o que
// src/billing/subscriptionStore.js espera (getProducts/purchase/
// restorePurchases/finishTransaction), com os IDs de produto vindos de
// src/billing/storeTiers.js.
//
// FLAG IMPORTANTE: este arquivo nunca foi compilado nem testado — não há
// Xcode instalado na máquina onde foi escrito. Plugin de dentro do app não
// é encontrado sozinho pelo Capacitor: quem o registra é
// MainViewController.swift. Antes de confiar nele, seguir
// docs/ios-passos-no-xcode.md:
// 1. Abrir ios/App/App.xcodeproj no Xcode (npx cap open ios — o projeto
//    usa Swift Package Manager, não há .xcworkspace de CocoaPods).
// 2. Pôr este arquivo e MainViewController.swift no alvo App e trocar a
//    classe do view controller no Main.storyboard.
// 3. Adicionar a capability "In-App Purchase" (Signing & Capabilities).
// 4. Resolver qualquer erro de build (a API do StoreKit 2/Capacitor pode
//    ter mudado desde que isso foi escrito).
// 5. Testar uma compra de verdade com uma conta Sandbox (App Store
//    Connect → Users and Access → Sandbox Testers).
import Capacitor
import StoreKit

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "StoreKitPlugin"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finishTransaction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendingPurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showManageSubscriptions", returnType: CAPPluginReturnPromise),
    ]

    // productIds: lista de com.jesuscorner.app.monthly.10 etc (ver
    // storeTiers.js). Devolve preço localizado real — é isso que
    // UpgradeScreen.jsx usa pra exibir o valor certo nos chips, não o
    // `value` estático do registro.
    @objc func getProducts(_ call: CAPPluginCall) {
        guard let productIds = call.getArray("productIds", String.self) else {
            call.reject("productIds required")
            return
        }
        Task {
            do {
                let products = try await Product.products(for: productIds)
                let result = products.map { product -> [String: Any] in
                    [
                        "productId": product.id,
                        "price": NSDecimalNumber(decimal: product.price).doubleValue,
                        "currencyCode": product.priceFormatStyle.currencyCode,
                    ]
                }
                call.resolve(["products": result])
            } catch {
                call.reject("Failed to fetch products: \(error.localizedDescription)")
            }
        }
    }

    // appAccountToken precisa ser um UUID — o backend (verify-apple-purchase.js)
    // usa isso pra confirmar que a compra pertence a quem está chamando.
    // subscriptionStore.js manda o user.id do Supabase, que já é um UUID
    // (auth.users.id) — UUID(uuidString:) aceita direto, e o servidor
    // compara sem diferenciar maiúsculas. Se um dia não for UUID, a compra
    // segue sem appAccountToken e o servidor só pula essa checagem.
    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId") else {
            call.reject("productId required")
            return
        }
        let appAccountToken = call.getString("appAccountToken")

        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("Product not found: \(productId)")
                    return
                }

                var options: Set<Product.PurchaseOption> = []
                if let tokenString = appAccountToken, let uuid = UUID(uuidString: tokenString) {
                    options.insert(.appAccountToken(uuid))
                }

                let result = try await product.purchase(options: options)

                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        // NÃO chama transaction.finish() aqui — só depois que o
                        // backend confirmar a verificação (ver finishTransaction
                        // abaixo, chamado por startIOSPurchase em
                        // subscriptionStore.js), pra não perder a chance de
                        // reentrega se a verificação do servidor falhar.
                        call.resolve([
                            "transactionId": String(transaction.id),
                            "jws": verification.jwsRepresentation,
                        ])
                    case .unverified:
                        call.reject("Transaction could not be verified by StoreKit")
                    }
                case .userCancelled:
                    call.reject("user_cancelled")
                case .pending:
                    call.reject("purchase_pending")
                @unknown default:
                    call.reject("Unknown purchase result")
                }
            } catch {
                call.reject("Purchase failed: \(error.localizedDescription)")
            }
        }
    }

    // Chamado por subscriptionStore.js só depois que /api/verify-apple-purchase
    // confirmar a compra no backend.
    @objc func finishTransaction(_ call: CAPPluginCall) {
        guard let transactionIdString = call.getString("transactionId"),
              let transactionId = UInt64(transactionIdString) else {
            call.reject("transactionId required")
            return
        }
        Task {
            for await verificationResult in Transaction.all {
                if case .verified(let transaction) = verificationResult, transaction.id == transactionId {
                    await transaction.finish()
                    call.resolve()
                    return
                }
            }
            call.reject("Transaction not found")
        }
    }

    // "Restaurar compras" (exigido pela Apple em app com assinatura):
    // sincroniza com a App Store (pode pedir a senha do Apple ID) e devolve
    // as assinaturas que valem agora nesta conta Apple — cada uma com o JWS
    // que o servidor confere em /api/verify-apple-purchase, como numa
    // compra nova (ver restoreIOSPurchases em subscriptionStore.js).
    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
            } catch {
                call.reject("Restore failed: \(error.localizedDescription)")
                return
            }
            var restored: [[String: Any]] = []
            for await verificationResult in Transaction.currentEntitlements {
                if case .verified(let transaction) = verificationResult, transaction.productType == .autoRenewable {
                    restored.append([
                        "transactionId": String(transaction.id),
                        "productId": transaction.productID,
                        "jws": verificationResult.jwsRepresentation,
                    ])
                }
            }
            call.resolve(["transactions": restored])
        }
    }

    // Igual ao restorePurchases, mas SEM AppStore.sync() — não pede senha
    // nem mostra nada. Serve pra recuperar em silêncio, ao abrir a tela de
    // planos, uma compra cobrada que o servidor não chegou a confirmar (ver
    // recoverIOSPurchases em subscriptionStore.js).
    @objc func pendingPurchases(_ call: CAPPluginCall) {
        Task {
            var found: [[String: Any]] = []
            for await verificationResult in Transaction.currentEntitlements {
                if case .verified(let transaction) = verificationResult, transaction.productType == .autoRenewable {
                    found.append([
                        "transactionId": String(transaction.id),
                        "productId": transaction.productID,
                        "jws": verificationResult.jwsRepresentation,
                    ])
                }
            }
            call.resolve(["transactions": found])
        }
    }

    // "Gerenciar assinatura": a tela de assinaturas da própria Apple, por
    // cima do app. Diferente do link apps.apple.com/account/subscriptions,
    // ela mostra também as assinaturas de TestFlight/Sandbox — é a que a
    // Apple recomenda e a que o revisor consegue usar. Resolve quando a
    // pessoa fecha a tela.
    @objc func showManageSubscriptions(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.reject("no_window_scene")
                return
            }
            do {
                try await AppStore.showManageSubscriptions(in: scene)
                call.resolve()
            } catch {
                call.reject("Failed to show manage subscriptions: \(error.localizedDescription)")
            }
        }
    }
}
