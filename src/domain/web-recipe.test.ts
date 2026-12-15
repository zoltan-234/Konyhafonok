import { hostOf, isoMinutes, normalizeUrl, readRecipeHtml } from './web-recipe'

const JSONLD_GRAPH = `<html><head>
<script type="application/ld+json">{ rossz json </script>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
  {"@type":"WebSite","name":"Oldal"},
  {"@type":["Recipe","NewsArticle"],"name":"Sütőtökkrémleves","recipeYield":["6 adag","6"],"totalTime":"PT40M",
   "image":[{"@type":"ImageObject","url":"https://kep.hu/a.jpg"}],
   "recipeIngredient":["1 kg sütőtök","2 db hagyma","1 l alaplé","só ízlés szerint","1 dl tejszín &amp; tejföl"],
   "recipeInstructions":[{"@type":"HowToSection","name":"Leves","itemListElement":[
     {"@type":"HowToStep","text":"A tököt &nbsp;felkockázzuk."},
     {"@type":"HowToStep","text":"<p>A hagymát megpirítjuk, rátesszük a tököt.</p>"}]},
     "Felöntjük az alaplével, és puhára főzzük, majd &quot;krémesre&quot; turmixoljuk."]}
]}
</script></head><body><h1>Leves</h1></body></html>`

const PLAIN_TEXT_PAGE = `<html><head><style>p{color:red}</style><script>var a = 1</script></head><body>
<h1>Rakott krumpli</h1><p>4 főre</p>
<h2>Hozzávalók</h2><ul><li>1 kg krumpli</li><li>6 tojás</li><li>25 dkg kolbász</li></ul>
<h2>Elkészítés</h2><p>A krumplit héjában megfőzzük. Rétegezzük, és 30 percig sütjük.</p>
</body></html>`

test('link és oldalnév', () => {
  expect(normalizeUrl('nosalty.hu/recept/a')).toBe('https://nosalty.hu/recept/a')
  expect(normalizeUrl(' https://www.Nosalty.hu/x?y=1 ')).toBe('https://www.Nosalty.hu/x?y=1')
  expect(normalizeUrl('zzz')).toBeNull(); expect(normalizeUrl('')).toBeNull(); expect(normalizeUrl('ftp://a.hu')).toBeNull()
  expect(hostOf('https://www.nosalty.hu/x')).toBe('nosalty.hu')
  expect(isoMinutes('PT1H30M')).toBe(90); expect(isoMinutes('PT45M')).toBe(45); expect(isoMinutes('P0DT2H')).toBe(120); expect(isoMinutes('x')).toBeNull()
})

test('gépi adat: @graph, @type tömb, szakasz, entitások', () => {
  const r = readRecipeHtml(JSONLD_GRAPH)
  expect(r).toMatchObject({ title: 'Sütőtökkrémleves', servings: 6, minutes: 40, from: 'jsonld', imageUrl: 'https://kep.hu/a.jpg' })
  expect(r!.ingredients[0]).toEqual({ name: 'Sütőtök', qty: 1, unit: 'kg' })
  expect(r!.ingredients[3]).toEqual({ name: 'Só', qty: null, unit: '' })
  expect(r!.ingredients[4]).toEqual({ name: 'Tejszín & tejföl', qty: 1, unit: 'dl' })
  expect(r!.steps).toEqual(['A tököt felkockázzuk.', 'A hagymát megpirítjuk, rátesszük a tököt.', 'Felöntjük az alaplével, és puhára főzzük, majd "krémesre" turmixoljuk.'])
})

test('gépi adat: sima objektum, idő két részből, szöveges lépések, adag nélkül', () => {
  const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Palacsinta","prepTime":"PT10M","cookTime":"PT20M","image":"https://k.hu/p.jpg",
    "recipeIngredient":["2 tojás","3 dl tej"],"recipeInstructions":"Összekeverjük. Kisütjük."}</script>`
  expect(readRecipeHtml(html)).toMatchObject({ title: 'Palacsinta', servings: 4, minutes: 30, imageUrl: 'https://k.hu/p.jpg', steps: ['Összekeverjük.', 'Kisütjük.'] })
})

test('gépi adat nélkül a szövegből; semmi → null', () => {
  const r = readRecipeHtml(PLAIN_TEXT_PAGE)
  expect(r).toMatchObject({ from: 'text', title: 'Rakott krumpli', servings: 4 })
  expect(r!.ingredients.map((i) => i.name)).toEqual(['Krumpli', 'Tojás', 'Kolbász'])
  expect(r!.steps.length).toBeGreaterThan(0)
  expect(readRecipeHtml('<html><p>Szia</p></html>')).toBeNull()
})

test('érvénytelen karakterkód nem borítja el a beolvasást', () => {
  const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Leves &#99999999; &#abc; &#33;","recipeIngredient":["1 db hagyma"]}</script>`
  expect(readRecipeHtml(html)!.title).toBe('Leves &#99999999; &#abc; !')
})
