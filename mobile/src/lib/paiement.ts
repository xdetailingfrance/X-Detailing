import * as WebBrowser from "expo-web-browser";
import { Linking, Platform } from "react-native";

/**
 * Page de paiement de Stripe, dans une fenêtre au-dessus de l'application.
 * Rend la main quand elle se ferme. Elle ne dit rien du résultat : c'est le
 * serveur qui le relit chez Stripe.
 */
export async function ouvrirPaiement(url: string) {
  if (Platform.OS === "web") {
    window.open(url, "_blank");
    return;
  }
  // La page de retour rouvre l'application : on referme alors la fenêtre.
  const retour = Linking.addEventListener("url", () => {
    if (Platform.OS === "ios") void WebBrowser.dismissBrowser();
  });
  try {
    await WebBrowser.openBrowserAsync(url, { createTask: false });
  } finally {
    retour.remove();
  }
}
