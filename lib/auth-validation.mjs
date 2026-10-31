const invalid=message=>Object.assign(new Error(message),{status:400});
export function email(value){const e=typeof value==='string'?value.trim().toLowerCase():'';if(e.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(e))throw invalid('Enter a valid email address.');return e;}
export function passwordPair(value,confirmation){if(typeof value!=='string'||value.length<12||value.length>128)throw invalid('Use a password of 12–128 characters. A long, unique passphrase works well.');if(value!==confirmation)throw invalid('The passwords do not match.');return value;}
export function displayUser(user){return {id:user.id,email:user.email,name:typeof user.user_metadata?.full_name==='string'?user.user_metadata.full_name.slice(0,60):'',verified:!!user.email_confirmed_at};}
