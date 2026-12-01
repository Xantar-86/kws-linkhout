/**
 * Tekst op het klembord zetten, ook waar navigator.clipboard ontbreekt.
 * De browser geeft het klembord enkel op https of localhost; wie de site via
 * een gewoon http-adres opent (bv. een lokaal ip-adres) krijgt anders geen
 * enkele reactie op de knop. Dan valt dit terug op de oude manier.
 */
export async function kopieer(tekst: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(tekst);
      return true;
    }
  } catch {
    // Probeer hieronder de oude manier.
  }
  try {
    const vak = document.createElement("textarea");
    vak.value = tekst;
    vak.setAttribute("readonly", "");
    vak.style.position = "fixed";
    vak.style.opacity = "0";
    document.body.appendChild(vak);
    vak.select();
    const gelukt = document.execCommand("copy");
    vak.remove();
    return gelukt;
  } catch {
    return false;
  }
}
