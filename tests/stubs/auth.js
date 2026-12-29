// Oturumu açık sahte kullanıcı
const user = { uid: 'u1', email: 'deneme@example.com', emailVerified: true, isAnonymous: false, displayName: 'Deneme', photoURL: '', providerData: [{ providerId: 'password' }], metadata: {}, getIdToken: async () => 'x', reload: async () => {} };
const auth = { currentUser: user };
const done = async () => ({ user });
export const getAuth = () => auth;
export const onAuthStateChanged = (a, f) => { setTimeout(() => (typeof f === 'function' ? f : f.next)(user), 5); return () => {}; };
export class GoogleAuthProvider { setCustomParameters() {} }
export class EmailAuthProvider { static credential() { return {}; } }
export { done as createUserWithEmailAndPassword, done as deleteUser, done as reauthenticateWithCredential, done as reauthenticateWithPopup, done as sendEmailVerification, done as sendPasswordResetEmail, done as signInWithEmailAndPassword, done as signInWithPopup, done as signOut, done as updatePassword, done as updateProfile };
