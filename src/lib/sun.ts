/**
 * 日の出・日の入りの時刻（日本時間、0時からの分）。NOAA の簡略式で、誤差は数分以内。
 * 通信なしで出せるので、電波のない釣り場でも使える。
 */
const rad = Math.PI / 180;

export function sunTimes(date: string, lat: number, lon: number): { rise: number; set: number } {
  const [y, m, d] = date.split('-').map(Number);
  const doy = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
  const g = ((2 * Math.PI) / 365) * (doy - 1);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  const ha = Math.acos(Math.max(-1, Math.min(1, cosH))) / rad;
  const tz = 9 * 60;
  return {
    rise: 720 - 4 * (lon + ha) - eqtime + tz,
    set: 720 - 4 * (lon - ha) - eqtime + tz,
  };
}
