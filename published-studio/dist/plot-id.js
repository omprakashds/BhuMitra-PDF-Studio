// Some XLSX writers serialize integer cells as "123.0". Only strip a
// zero fractional part from a complete numeric ID, never from area data.
export const plotId=value=>String(value??'').trim().toLowerCase()
 .replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
 .replace(/[⁄∕]/g,'/').replace(/[\s\u200b\u200e\u200f\ufeff]/g,'')
 .replace(/^(\d+)\.0+$/,'$1');
