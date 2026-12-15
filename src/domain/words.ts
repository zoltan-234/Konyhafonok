import type { Dept } from './depts'
import { normalize } from './format'

/** Az induló szókincs, részlegenként; egyszer töltődik be, utána a felhasználóé. */
export const BASE_WORDS: Record<Dept, string> = {
  Zöldség: 'Krumpli, Vöröshagyma, Lilahagyma, Újhagyma, Fokhagyma, Póréhagyma, Paprika, Kápia paprika, Paradicsom, Koktélparadicsom, Sárgarépa, Fehérrépa, Zeller, Karalábé, Uborka, Cukkini, Padlizsán, Brokkoli, Karfiol, Kelbimbó, Kelkáposzta, Fejes káposzta, Lilakáposzta, Savanyú káposzta, Kínai kel, Jégsaláta, Fejes saláta, Rukkola, Spenót, Sóska, Gomba, Sütőtök, Édesburgonya, Cékla, Retek, Zöldborsó, Zöldbab, Kukorica, Petrezselyem, Kapor, Gyömbér, Spárga, Avokádó',
  Gyümölcs: 'Alma, Körte, Banán, Narancs, Mandarin, Citrom, Lime, Szőlő, Eper, Málna, Áfonya, Meggy, Cseresznye, Szilva, Őszibarack, Sárgabarack, Dinnye, Ananász, Kivi, Gránátalma',
  Pékáru: 'Kenyér, Kifli, Zsemle, Bagett, Pita, Tortilla, Toastkenyér, Zsemlemorzsa',
  Hús: 'Csirkemell, Csirkecomb, Csirkeszárny, Darált hús, Sertéskaraj, Sertéscomb, Tarja, Oldalas, Marhahús, Pulykamell, Kacsamell, Kolbász, Sonka, Szalonna, Bacon, Virsli, Szalámi, Lazac, Tonhal, Halfilé',
  Tejtermék: 'Tej, Tejföl, Tejszín, Habtejszín, Főzőtejszín, Vaj, Margarin, Túró, Joghurt, Görög joghurt, Kefir, Trappista sajt, Parmezán, Mozzarella, Feta sajt, Mascarpone, Krémsajt, Tojás',
  Italok: 'Ásványvíz, Narancslé, Almalé, Kávé, Tea, Sör, Vörösbor, Fehérbor',
  Fűszer: 'Só, Bors, Pirospaprika, Füstölt paprika, Kömény, Majoranna, Oregánó, Bazsalikom, Kakukkfű, Rozmaring, Babérlevél, Curry, Kurkuma, Fahéj, Szerecsendió, Chili, Vaníliás cukor, Vegeta',
  Egyéb: 'Liszt, Rétesliszt, Teljes kiőrlésű liszt, Cukor, Porcukor, Barna cukor, Méz, Élesztő, Sütőpor, Szódabikarbóna, Étkezési keményítő, Rizs, Tészta, Spagetti, Búzadara, Zabpehely, Olaj, Olívaolaj, Ecet, Balzsamecet, Mustár, Ketchup, Majonéz, Szójaszósz, Sűrített paradicsom, Passzírozott paradicsom, Paradicsomkonzerv, Bab, Lencse, Csicseriborsó, Dió, Mandula, Mogyoró, Mák, Mazsola, Kakaópor, Csokoládé, Lekvár, Pudingpor, Húsleveskocka',
  Háztartás: 'Mosogatószer, Mosópor, Öblítő, Vécépapír, Papírtörlő, Zsebkendő, Szalvéta, Szemeteszsák, Alufólia, Sütőpapír, Szappan, Sampon, Tusfürdő, Fogkrém',
}

/** A q és a szó legjobban illő elejének távolsága (hány betű elírás). */
function prefixDistance(q: string, word: string): number {
  let row = Array.from({ length: word.length + 1 }, (_, j) => j)
  for (let i = 1; i <= q.length; i++) {
    const next = [i]
    for (let j = 1; j <= word.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (q[i - 1] === word[j - 1] ? 0 : 1))
    row = next
  }
  return Math.min(...row)
}

/** Legfeljebb 5 javaslat: a szó eleje, egy szavának eleje, a belseje, végül elírással (4+ betűnél 1, 7+ betűnél 2 hiba). */
export function suggestWords(words: string[], text: string): string[] {
  const q = normalize(text)
  if (q.length < 2) return []
  const typo = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0
  return words.flatMap((name) => {
    const key = normalize(name)
    if (key === q) return []
    const rank = key.startsWith(q) ? 0 : key.includes(` ${q}`) ? 1 : q.length >= 3 && key.includes(q) ? 2 : 3
    const d = rank < 3 || !typo ? 0 : prefixDistance(q, key)
    return rank === 3 && (!typo || d > typo) ? [] : [{ name, score: rank + d }]
  }).sort((a, b) => a.score - b.score || a.name.length - b.name.length || a.name.localeCompare(b.name, 'hu'))
    .slice(0, 5).map((x) => x.name)
}
