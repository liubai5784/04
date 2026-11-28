const enc = new TextEncoder();
export const hex = data => [...new Uint8Array(data)].map(b => b.toString(16).padStart(2,'0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async text => hex(await crypto.subtle.digest('SHA-256',enc.encode(text)));
const prefix = 'pbkdf2-sha256-v1:';
export const hashed = value => /^pbkdf2-sha256-v1:[a-f0-9]{64}:[a-f0-9]{64}$/.test(value);
export async function encodePassword(pass,salt=random()){
  const key=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);
  const derived=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:100000,hash:'SHA-256'},key,256);
  return prefix+salt+':'+hex(derived);
}
export async function verifyPassword(pass,stored){
  if(!hashed(stored))return pass===stored;
  const candidate=await encodePassword(pass,stored.split(':')[1]);
  let diff=0;for(let i=0;i<candidate.length;i++)diff|=candidate.charCodeAt(i)^stored.charCodeAt(i);
  return diff===0;
}
