/**
 * Notifications sur téléphone, relayées par Expo vers Apple et Google.
 *
 * Un envoi raté ne remet jamais en cause ce qui l'a déclenché : rien ici ne
 * lève d'erreur, et l'attente est bornée. La notification reste lisible dans
 * l'application, où elle est enregistrée avant de partir.
 */
import { db } from "@/lib/db";

const HOTE = () => process.env.EXPO_PUSH_HOST ?? "https://exp.host";
const LOT = 100;
const APPAREILS_PAR_COMPTE = 10;
export const JETON_VALIDE = /^Expo(nent)?PushToken\[[\w-]{10,80}\]$/;

type Ticket = { status: "ok" | "error"; id?: string; details?: { error?: string } };

async function appeler<T>(chemin: string, corps: unknown): Promise<T | null> {
  try {
    const reponse = await fetch(`${HOTE()}/--/api/v2/push/${chemin}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(5000),
    });
    if (!reponse.ok) throw new Error(`Expo a répondu ${reponse.status}`);
    return ((await reponse.json()) as { data?: T }).data ?? null;
  } catch (e) {
    console.error("Notifications sur téléphone :", e);
    return null;
  }
}

/** Rattache un téléphone au compte qui vient de s'y connecter. */
export async function inscrireAppareil(utilisateurId: string, jeton: string, plateforme: "ios" | "android") {
  await db.appareilMobile.upsert({
    where: { jeton },
    create: { jeton, plateforme, utilisateurId },
    update: { plateforme, utilisateurId, vuAt: new Date() },
  });
  const anciens = await db.appareilMobile.findMany({ where: { utilisateurId }, orderBy: { vuAt: "desc" }, skip: APPAREILS_PAR_COMPTE, select: { id: true } });
  if (anciens.length) await db.appareilMobile.deleteMany({ where: { id: { in: anciens.map((a) => a.id) } } });
}

export async function retirerAppareil(jeton: string) {
  await db.appareilMobile.deleteMany({ where: { jeton } });
}

/** Envoie sur tous les téléphones des comptes désignés, encore actifs. */
export async function pousser(utilisateurIds: string[], message: { titre: string; corps?: string | null; lien?: string | null }) {
  try {
    const appareils = await db.appareilMobile.findMany({
      where: { utilisateurId: { in: utilisateurIds }, utilisateur: { actif: true } },
      select: { id: true, jeton: true, utilisateurId: true },
    });
    if (appareils.length === 0) return;
    const nonLues = new Map(
      (await db.notificationPro.groupBy({ by: ["utilisateurId"], where: { utilisateurId: { in: utilisateurIds }, lu: false }, _count: true })).map(
        (g) => [g.utilisateurId, g._count] as const
      )
    );
    for (let i = 0; i < appareils.length; i += LOT) {
      const lot = appareils.slice(i, i + LOT);
      const tickets = await appeler<Ticket[]>(
        "send",
        lot.map((a) => ({
          to: a.jeton,
          title: message.titre,
          ...(message.corps ? { body: message.corps } : {}),
          data: { lien: message.lien ?? null },
          sound: "default",
          badge: nonLues.get(a.utilisateurId) ?? 1,
          channelId: "rendez-vous",
          priority: "high",
          // Un « opérateur en route » reçu le lendemain n'apprend plus rien.
          ttl: 6 * 3600,
        }))
      );
      for (const [rang, ticket] of (tickets ?? []).entries()) {
        const appareil = lot[rang];
        if (!appareil) continue;
        if (ticket.details?.error === "DeviceNotRegistered") await db.appareilMobile.deleteMany({ where: { id: appareil.id } });
        else if (ticket.id) await db.appareilMobile.updateMany({ where: { id: appareil.id }, data: { dernierRecu: ticket.id } });
        else console.error("Notification refusée", ticket.details?.error ?? ticket.status);
      }
    }
  } catch (e) {
    console.error("Notifications sur téléphone :", e);
  }
}

/**
 * Oublie les téléphones où l'application n'est plus installée. Apple et
 * Google ne le disent qu'après coup, dans le reçu ; appelée une fois par jour.
 */
export async function oublierAppareilsPerdus() {
  const appareils = await db.appareilMobile.findMany({ where: { dernierRecu: { not: null } }, select: { id: true, dernierRecu: true } });
  let perdus = 0;
  for (let i = 0; i < appareils.length; i += LOT * 3) {
    const lot = appareils.slice(i, i + LOT * 3);
    const recus = await appeler<Record<string, Ticket>>("getReceipts", { ids: lot.map((a) => a.dernierRecu) });
    if (!recus) continue;
    const morts = lot.filter((a) => recus[a.dernierRecu!]?.details?.error === "DeviceNotRegistered").map((a) => a.id);
    if (morts.length) perdus += (await db.appareilMobile.deleteMany({ where: { id: { in: morts } } })).count;
  }
  return perdus;
}
