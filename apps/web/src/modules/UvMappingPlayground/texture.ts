/**
 * Les textures de test, dessinées sur un canevas : la même image sert au fond de l'éditeur d'UV
 * et à la texture du cube, pour qu'on retrouve chaque case aux deux endroits.
 */

export type NomTexture = 'damier' | 'coordonnees' | 'logo'

const TAILLE = 512

export function dessinerTexture(nom: NomTexture): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = TAILLE
  const g = c.getContext('2d')!
  const n = 8
  const k = TAILLE / n

  if (nom === 'damier') {
    // Damier repérable : colonnes A à H le long de U, lignes 1 à 8 le long de V (1 en bas).
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const sombre = (i + j) % 2 === 0
        const teinte = Math.round((i / n) * 300)
        g.fillStyle = sombre ? `hsl(${teinte} 45% 28%)` : `hsl(${teinte} 70% 78%)`
        g.fillRect(i * k, (n - 1 - j) * k, k, k)
        g.fillStyle = sombre ? '#f4f5f8' : '#14161b'
        g.font = `700 ${k * 0.38}px system-ui, sans-serif`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(`${'ABCDEFGH'[i]}${j + 1}`, i * k + k / 2, (n - 1 - j) * k + k / 2)
      }
  } else if (nom === 'coordonnees') {
    // La couleur EST la coordonnée : rouge = U, vert = V, comme une sortie UV branchée sur Base Color.
    const img = g.createImageData(TAILLE, TAILLE)
    for (let y = 0; y < TAILLE; y++)
      for (let x = 0; x < TAILLE; x++) {
        const o = (y * TAILLE + x) * 4
        img.data[o] = (x / (TAILLE - 1)) * 255
        img.data[o + 1] = (1 - y / (TAILLE - 1)) * 255
        img.data[o + 2] = 0
        img.data[o + 3] = 255
      }
    g.putImageData(img, 0, 0)
    g.strokeStyle = 'rgba(255,255,255,0.55)'
    g.lineWidth = 2
    for (let i = 1; i < n; i++) {
      g.beginPath()
      g.moveTo(i * k, 0)
      g.lineTo(i * k, TAILLE)
      g.moveTo(0, i * k)
      g.lineTo(TAILLE, i * k)
      g.stroke()
    }
  } else {
    // Une décalcomanie : fond neutre, flèche vers +V et texte, pour voir l'orientation et le miroir.
    g.fillStyle = '#d9dde5'
    g.fillRect(0, 0, TAILLE, TAILLE)
    g.strokeStyle = '#9aa2b1'
    g.lineWidth = 6
    g.strokeRect(12, 12, TAILLE - 24, TAILLE - 24)
    g.fillStyle = '#e8590c'
    g.beginPath()
    g.moveTo(TAILLE / 2, 60)
    g.lineTo(TAILLE / 2 + 110, 200)
    g.lineTo(TAILLE / 2 + 45, 200)
    g.lineTo(TAILLE / 2 + 45, 300)
    g.lineTo(TAILLE / 2 - 45, 300)
    g.lineTo(TAILLE / 2 - 45, 200)
    g.lineTo(TAILLE / 2 - 110, 200)
    g.closePath()
    g.fill()
    g.fillStyle = '#14161b'
    g.font = `800 92px system-ui, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('3DATR', TAILLE / 2, 400)
  }
  return c
}
