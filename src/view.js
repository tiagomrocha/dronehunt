// FOV vertical (graus) da cena 3D para casar com o vídeo em object-fit: cover.
// O navegador não informa o FOV da câmera; ~66° no lado maior do quadro é uma
// aproximação para a câmera principal de celulares. Ajuste aqui se destoar.
export const LONG_SIDE_FOV = 66;

export function matchFov(videoW, videoH, viewW, viewH, longFov = LONG_SIDE_FOV) {
  const focal = Math.max(videoW, videoH) / 2 / Math.tan((longFov * Math.PI) / 360);
  const scale = Math.max(viewW / videoW, viewH / videoH);
  return (Math.atan(viewH / scale / 2 / focal) * 360) / Math.PI;
}
