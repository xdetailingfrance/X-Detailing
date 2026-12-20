import { View } from "react-native";
import { duree, euros } from "@/lib/format";
import { arrondi, formulesPour, libelleDuree, nombre, totauxDevis, type LigneDevis, type Option } from "@/lib/prix";
import { c } from "@/lib/theme";
import { Bouton, Carte, Champ, Choix, Info, Puce, Puces, T, Touche } from "@/ui/base";

/** Une formule et son prix : celui de la promotion, le tarif plein barré à côté. */
export function ChoixFormule({ formules, valeur, onChange }: { formules: ReturnType<typeof formulesPour>; valeur: string; onChange: (id: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      {formules.map((p) => {
        const actif = p.id === valeur;
        const promo = p.tarif.prixPromo ?? null;
        const encre = actif ? "#fff" : c.encre;
        return (
          <Touche
            key={p.id}
            onPress={() => onChange(p.id)}
            accessibilityState={{ selected: actif }}
            accessibilityLabel={`${p.nom}, ${euros(promo ?? p.tarif.prix)}${promo != null ? ` au lieu de ${euros(p.tarif.prix)}` : ""}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: actif ? c.accent : c.surface }}
          >
            <View style={{ flex: 1 }}>
              <T poids="demi" couleur={encre}>{p.nom}</T>
              <T taille={14} couleur={actif ? c.surAccent : c.gris}>{[duree(p.dureeMinutes), promo != null && p.tarif.promotion].filter(Boolean).join(" · ")}</T>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <T poids="gras" taille={17} couleur={encre}>{euros(promo ?? p.tarif.prix)}</T>
              {promo != null && <T taille={14} couleur={actif ? c.surAccent : c.gris} style={{ textDecorationLine: "line-through" }}>{euros(p.tarif.prix)}</T>}
            </View>
          </Touche>
        );
      })}
    </View>
  );
}

export function ChoixOptions({ options, valeur, onChange }: { options: Option[]; valeur: Record<string, number>; onChange: (v: Record<string, number>) => void }) {
  if (!options.length) return null;
  const compter = (o: Option) => onChange({ ...valeur, [o.id]: ((valeur[o.id] ?? 0) + 1) % ((o.quantiteMax ?? 1) + 1) });
  return (
    <>
      <T poids="moyen" taille={15}>Options</T>
      <Puces>{options.map((o) => <Puce key={o.id} actif={!!valeur[o.id]} onPress={() => compter(o)}>{`${o.nom} · ${euros(o.prix, 0)}${(valeur[o.id] ?? 0) > 1 ? ` × ${valeur[o.id]}` : ""}`}</Puce>)}</Puces>
      {options.some((o) => (o.quantiteMax ?? 1) > 1) && <T taille={14} couleur={c.gris}>Touchez plusieurs fois une option à l&apos;unité pour en ajouter.</T>}
    </>
  );
}
export const totalOptions = (options: Option[], choisies: Record<string, number>) => options.reduce((s, o) => s + o.prix * (choisies[o.id] ?? 0), 0);
export const optionIds = (choisies: Record<string, number>) => Object.entries(choisies).flatMap(([id, n]) => Array<string>(n).fill(id));

/** Une ligne en cours de saisie : les nombres restent du texte, virgule comprise. */
export type LigneSaisie = { cle: number; libelle: string; passages: string; prixHt: string; rythme: LigneDevis["rythme"] };
let compteur = 0;
export const ligneVide = (): LigneSaisie => ({ cle: ++compteur, libelle: "", passages: "1", prixHt: "", rythme: "MOIS" });

/** Les lignes prêtes à partir, ou ce qui manque à la première incomplète. */
export function lireLignes(lignes: LigneSaisie[]): { lignes: LigneDevis[]; manque: string | null } {
  const lues: LigneDevis[] = [];
  let manque: string | null = null;
  for (const [i, l] of lignes.entries()) {
    const passages = nombre(l.passages);
    const prixHt = nombre(l.prixHt);
    const bon = passages != null && Number.isInteger(passages) && passages > 0;
    if (bon && prixHt != null && prixHt >= 0) lues.push({ libelle: l.libelle.trim(), passages, prixHt: arrondi(prixHt), rythme: l.rythme });
    manque ??= !l.libelle.trim() ? `la prestation, ligne ${i + 1}` : !bon ? `le nombre de passages, ligne ${i + 1}` : prixHt == null || prixHt < 0 ? `le prix, ligne ${i + 1}` : null;
  }
  return { lignes: lues, manque };
}

const DUREES = [null, 3, 6, 12, 24];

/** Devis de société : une durée, et des passages au prix voulu. */
export function LignesSociete({ lignes, mois, onLignes, onMois }: { lignes: LigneSaisie[]; mois: number | null; onLignes: (l: LigneSaisie[]) => void; onMois: (m: number | null) => void }) {
  const changer = (cle: number, patch: Partial<LigneSaisie>) => onLignes(lignes.map((l) => (l.cle === cle ? { ...l, ...patch } : l)));
  const t = totauxDevis(lireLignes(lignes).lignes, mois);
  return (
    <>
      <T poids="moyen" taille={15}>Durée</T>
      <Puces>{DUREES.map((d) => <Puce key={d ?? 0} actif={mois === d} onPress={() => onMois(d)}>{libelleDuree(d)}</Puce>)}</Puces>
      <Champ nom="Ou un autre nombre de mois" keyboardType="number-pad" maxLength={2} value={mois == null ? "" : String(mois)} onChangeText={(v) => onMois(Math.min(60, Number(v.replace(/\D/g, ""))) || null)} />
      {lignes.map((l, i) => (
        <Carte key={l.cle} style={{ gap: 14 }}>
          <Champ nom={`Prestation ${i + 1}`} placeholder="Nettoyage extérieur" maxLength={120} value={l.libelle} onChangeText={(v) => changer(l.cle, { libelle: v })} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}><Champ nom="Passages" keyboardType="number-pad" maxLength={4} value={l.passages} onChangeText={(v) => changer(l.cle, { passages: v })} /></View>
            <View style={{ flex: 1 }}><Champ nom="Prix HT en tout" placeholder="200" keyboardType="decimal-pad" value={l.prixHt} onChangeText={(v) => changer(l.cle, { prixHt: v })} /></View>
          </View>
          {mois != null && <Choix valeur={l.rythme} onChange={(rythme) => changer(l.cle, { rythme })} options={[{ valeur: "MOIS", libelle: "Chaque mois" }, { valeur: "UNE_FOIS", libelle: "Une seule fois" }]} />}
          {lignes.length > 1 && <Bouton genre="pale" onPress={() => onLignes(lignes.filter((x) => x.cle !== l.cle))}>Retirer cette ligne</Bouton>}
        </Carte>
      ))}
      {lignes.length < 20 && <Bouton genre="pale" onPress={() => onLignes([...lignes, ligneVide()])}>Ajouter une ligne</Bouton>}
      <View style={{ gap: 8 }}>
        {mois != null && <Info nom="Par mois, HT" valeur={euros(t.mensuelHt)} />}
        <Info nom={`${t.passages} passage${t.passages > 1 ? "s" : ""}${mois ? ` sur ${libelleDuree(mois)}` : ""}, HT`} valeur={euros(t.ht)} />
        <Info nom="TVA 20 %" valeur={euros(t.tva)} />
      </View>
    </>
  );
}
