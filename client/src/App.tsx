import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { trpc } from "./lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Toaster, toast } from "sonner";
import { Pill, Users, Bell, Mic, MicOff, Volume2, Camera, Upload, HelpCircle, CheckCircle2, Clock, HeartHandshake, MessageCircle, LogOut, Plus, Trash2, Send, Sparkles, ShieldCheck, ScanLine } from "lucide-react";

type View = "landing"|"login"|"signup"|"caregiver"|"senior"|"family"|"meds"|"history"|"notifications"|"assistant"|"scan"|"join"|"profile";
const errMsg = (e:any)=> e?.message || "Something went wrong";

function pickVoiceFor(prefix:string){
  try{
    const vs = speechSynthesis.getVoices(); if(!vs.length) return null;
    const norm = (l:string)=>l.toLowerCase().replace("_","-");
    const p = prefix.toLowerCase();
    return vs.find(v=>norm(v.lang)===p) || vs.find(v=>norm(v.lang).startsWith(p)) || (p.startsWith("ar") ? (vs.find(v=>/arab|عرب/i.test(v.name)) || null) : null);
  }catch{ return null; }
}
function pickArabicVoice(){ return pickVoiceFor("ar-eg") || pickVoiceFor("ar"); }
function primeVoices(){ try{ speechSynthesis.getVoices(); }catch{} }
try{ speechSynthesis.getVoices(); speechSynthesis.addEventListener?.("voiceschanged", ()=>{ try{ speechSynthesis.getVoices(); }catch{} }); }catch{}
function unlockAudio(){
  try{ const AC:any = (window as any).AudioContext || (window as any).webkitAudioContext; if(AC){ const ctx = new AC(); ctx.resume(); } }catch{}
  try{ const a = new Audio(); a.play().catch(()=>{}); }catch{}
}
function googleArabicAudio(text:string){
  const url = "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&q=" + encodeURIComponent(text.slice(0,190)) + "&tl=ar";
  return new Audio(url);
}
/* Speak Arabic text: use a real Arabic device voice if present, otherwise Google Arabic TTS audio.
   Calls onDone exactly once (event or safety timeout, whichever comes first). */
function speakArabicOnce(text:string, rate:number, onDone:()=>void){
  let finished = false;
  const finish = () => { if(finished) return; finished = true; onDone(); };
  const safety = setTimeout(finish, Math.min(14000, Math.max(5000, text.length * 130 / Math.max(rate,0.5) + 2500)));
  const doneOnce = () => { clearTimeout(safety); finish(); };
  const v = pickArabicVoice();
  if(v){
    try{
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang || "ar-EG"; u.rate = rate; u.pitch = 1.05;
      u.onend = doneOnce; u.onerror = doneOnce;
      speechSynthesis.speak(u);
      return "voice:" + v.name;
    }catch{ clearTimeout(safety); }
  }
  try{
    const a = googleArabicAudio(text);
    a.onended = doneOnce; a.onerror = doneOnce;
    const pr = a.play();
    if(pr && typeof pr.catch === "function") pr.catch(()=>{ /* blocked: fall back to device TTS */ try{ const u = new SpeechSynthesisUtterance(text); u.lang="ar-EG"; u.rate=rate; u.onend=doneOnce; u.onerror=doneOnce; speechSynthesis.speak(u); }catch{ doneOnce(); } });
    return "google-ar";
  }catch{ doneOnce(); return "failed"; }
}
function speak(text:string, rate=0.95){
  try{
    const isAr = /[؀-ۿ]/.test(text);
    if(isAr){ try{ speechSynthesis.cancel(); }catch{} speakArabicOnce(text, rate, ()=>{}); return; }
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoiceFor("en-us") || pickVoiceFor("en"); if(v) u.voice = v; u.lang = "en-US"; u.rate = rate;
    if(speechSynthesis.speaking){ speechSynthesis.cancel(); setTimeout(()=>{ try{ speechSynthesis.speak(u); }catch{} }, 90); }
    else speechSynthesis.speak(u);
  }catch{}
}
function useSpeech(onText:(t:string)=>void){
  const [listening,setListening]=useState(false); const recRef=useRef<any>(null);
  const toggle=()=>{ if(listening){ recRef.current?.stop(); setListening(false); return; }
    const SR=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
    if(!SR){ toast.error("Speech recognition is not supported in this browser — please type instead."); return; }
    const r=new SR(); r.lang="ar-EG"; r.interimResults=false; r.onresult=(e:any)=>{ onText(e.results[0][0].transcript); }; r.onend=()=>setListening(false); r.onerror=()=>setListening(false);
    recRef.current=r; r.start(); setListening(true); };
  return {listening,toggle};
}


/* ===== Language (AR/EN) ===== */
type Lang = "ar" | "en";
const STRINGS: Record<string, { ar: string; en: string }> = {
  login: { ar: "تسجيل الدخول", en: "Login" }, signup: { ar: "إنشاء حساب", en: "Create account" },
  joinCode: { ar: "الانضمام بكود العائلة", en: "Join with Family Code" }, back: { ar: "رجوع", en: "Back" },
  logout: { ar: "خروج", en: "Log out" },
  nav_caregiver: { ar: "لوحة التحكم", en: "Dashboard" }, nav_family: { ar: "العائلة", en: "Family" },
  nav_meds: { ar: "الأدوية", en: "Medications" }, nav_history: { ar: "السجل", en: "History" },
  nav_notifications: { ar: "التنبيهات", en: "Alerts" }, nav_assistant: { ar: "المساعد الذكي", en: "AI Assistant" },
  nav_scan: { ar: "تصوير الروشتة / الدواء", en: "Scan Rx / Med" }, nav_profile: { ar: "حسابي", en: "Profile" },
  dash_title: { ar: "لوحة متابعة العائلة", en: "Family Care Dashboard" },
  dash_members: { ar: "فرد مرتبط بالعائلة", en: "Family members linked" }, dash_today: { ar: "جرعة مجدولة النهارده", en: "Doses scheduled today" },
  dash_confirmed: { ar: "تم تأكيدها", en: "Confirmed taken" }, dash_awaiting: { ar: "لسه ما تأكدتش", en: "Awaiting confirmation" },
  dash_todayDoses: { ar: "أدوية النهارده", en: "Today's doses" }, dash_family: { ar: "العائلة · آخر نشاط", en: "Family · latest activity" },
  hero_tag: { ar: "إدارة أدوية ذكية ورعاية عائلية", en: "Smart Medication & Family Care" },
  hero1: { ar: "صحّتك،", en: "Your Health," }, hero2: { ar: "متصلة بعائلتك.", en: "Connected to Your Family." },
  hero_desc: { ar: "نساعدك أنت وأبوك وأمك تفتكروا الأدوية في مواعيدها، مع متابعة آمنة من الابن ومساعد صوتي ذكي بالعامية المصرية.", en: "Helping you and your parents remember medications on time, with safe family follow-up and a smart Arabic voice assistant." },
  start_caregiver: { ar: "ابدأ كابن / مقدم رعاية", en: "Start as caregiver" },
  parent_join_btn: { ar: "أنا الأب / الأم — انضم بكود", en: "I'm the parent — join with code" },
  senior_hello: { ar: "أهلاً", en: "Hello" }, senior_next: { ar: "الدواء اللي جاي", en: "Next medication" },
  senior_now: { ar: "معاده جه دلوقتي", en: "It's time now" },
  senior_took: { ar: "خدته خلاص ✓", en: "I took it ✓" }, senior_snooze: { ar: "ذكّرني بعد شوية", en: "Remind me later" },
  senior_listen: { ar: "اسمع التنبيه", en: "Hear reminder" },
  senior_help: { ar: "عايز مساعدة من ابني", en: "I need my son's help" },
  senior_assistant: { ar: "المساعد الذكي", en: "AI Assistant" },
  senior_today: { ar: "أدوية النهارده", en: "Today's medications" },
  senior_mymeds: { ar: "أدويتي الحالية", en: "My current medications" },
  senior_done: { ar: "خلصت أدوية النهارده 🎉", en: "Today's medications are done 🎉" },
  senior_done_sub: { ar: "برافو عليك! مفيش دواء تاني النهارده.", en: "Well done! No more medications today." },
  senior_no_today: { ar: "مفيش أدوية النهارده. ابنك هيضيفها هنا.", en: "No medications today. Your son will add them here." },
  senior_no_meds: { ar: "لسه مفيش أدوية متضافة.", en: "No medications added yet." },
  senior_times: { ar: "المواعيد", en: "Times" },
  senior_alert_start: { ar: "🔔 شغّل التنبيه الصوتي المستمر", en: "🔔 Start continuous voice reminder" },
  senior_alert_hint: { ar: "هيكلمك ورا بعضه من غير سكوت لحد ما تقول «خدته» فيسكت لوحده على طول.", en: "It will repeat back-to-back without stopping until you say “I took it”, then it stops by itself." },
  senior_alert_on: { ar: "التنبيه شغال…", en: "Reminder is on…" },
  senior_hearing: { ar: "أنا سامعك دلوقتي — قول «خدته» لما تاخد الدواء", en: "I'm listening now — say “I took it” when you take it" },
  senior_alert_stop: { ar: "وقف التنبيه", en: "Stop reminder" },
  senior_or_say: { ar: "أو قول بصوتك: «خدته»", en: "Or say out loud: “I took it”" },
  senior_voice_rate: { ar: "سرعة الصوت", en: "Voice speed" },
  senior_ask_placeholder: { ar: "اكتب أو اتكلم…", en: "Type or speak…" },
  senior_close: { ar: "اقفل", en: "Close" },
  senior_check_btn: { ar: "📷 صوّر الدوا واتأكد", en: "📷 Photograph medicine & check" },
  senior_check_title: { ar: "اتأكد من الدواء بالتصوير", en: "Check your medicine by photo" },
  senior_check_hint: { ar: "صوّر علبة الدوا أو ارفع صورتها، وهنقولك هي في قايمتك ولا لأ، وخدتها النهارده ولا لسه.", en: "Photograph the medicine pack or upload its photo, and we'll tell you if it's on your list and whether you took it today." },
  senior_check_camera: { ar: "📸 افتح الكاميرا", en: "📸 Open camera" },
  senior_check_upload: { ar: "🖼️ ارفع صورة", en: "🖼️ Upload photo" },
  senior_check_go: { ar: "اتأكد دلوقتي", en: "Check now" },
  senior_check_analyzing: { ar: "جارٍ فحص الصورة…", en: "Checking the photo…" },
  senior_check_inlist: { ar: "✅ الدواء ده في قايمتك", en: "✅ This medicine IS on your list" },
  senior_check_notinlist: { ar: "⚠️ الدواء ده مش في قايمتك", en: "⚠️ This medicine is NOT on your list" },
  senior_check_took: { ar: "خدته النهارده خلاص ✓", en: "You already took it today ✓" },
  senior_check_nottaken: { ar: "لسه ما خدتوش النهارده", en: "You haven't taken it yet today" },
  senior_check_next: { ar: "معاده", en: "Due at" },
  senior_check_recognized: { ar: "اللي ظهر في الصورة:", en: "Recognized from the photo:" },
  senior_check_warning: { ar: "خد بالك: الصورة دي مش دليل طبي. لو شاكك في حاجة، اسأل ابنك أو الصيدلي قبل ما تاخد أي حاجة.", en: "Note: this photo check is not medical proof. If unsure, ask your son or the pharmacist before taking anything." },
  senior_check_retry: { ar: "صوّر تاني", en: "Photograph again" },
  senior_check_marktook: { ar: "خدته دلوقتي ✓", en: "I just took it ✓" },
  senior_check_err: { ar: "معرفناش نقرا الصورة. صوّر العلبة تاني في إضاءة أوضح، أو اسأل ابنك.", en: "We couldn't read the photo. Try again in brighter light, or ask your son." },
};
const LangCtx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: string) => string }>({ lang: "ar", setLang: () => {}, t: (k: string) => STRINGS[k]?.ar || k });
function useLang() { return useContext(LangCtx); }
function LangToggle() {
  const { lang, setLang } = useLang();
  return <div className="flex items-center gap-1 bg-white border border-teal-200 rounded-full p-1 shadow-sm" dir="ltr">
    <button onClick={() => setLang("ar")} className={`px-3 py-1 rounded-full text-sm font-bold ${lang === "ar" ? "bg-teal-600 text-white" : "text-slate-600"}`}>عربي</button>
    <button onClick={() => setLang("en")} className={`px-3 py-1 rounded-full text-sm font-bold ${lang === "en" ? "bg-teal-600 text-white" : "text-slate-600"}`}>EN</button>
  </div>;
}

export default function App(){
  const [lang,setLangState]=useState<Lang>(() => ((localStorage.getItem("medimate_lang") as Lang) || "ar"));
  const setLang=(l:Lang)=>{ setLangState(l); try{localStorage.setItem("medimate_lang",l);}catch{} };
  useEffect(()=>{ document.documentElement.lang=lang; document.documentElement.dir=lang==="ar"?"rtl":"ltr"; },[lang]);
  const t=(k:string)=>STRINGS[k]?.[lang]||k;
  const [view,setView]=useState<View>("landing");
  const meQ=trpc.auth.me.useQuery(undefined,{retry:false});
  const me=meQ.data;
  useEffect(()=>{ if(me?.role==="caregiver") setView("caregiver"); if(me?.role==="senior") setView("senior"); },[me?.id]);
  const logout=trpc.auth.logout.useMutation({onSuccess:()=>{window.location.reload();}});

  if(meQ.isLoading) return <div className="min-h-screen grid place-items-center text-teal-800">MEDIMATE AI — loading…</div>;
  const inner = me?.role==="senior"
    ? <SeniorApp onLogout={()=>logout.mutate()} />
    : me?.role==="caregiver"
    ? <CaregiverApp view={view} setView={setView} onLogout={()=>logout.mutate()} />
    : <>
        {view==="login" && <AuthPage mode="login" go={setView}/>}
        {view==="signup" && <AuthPage mode="signup" go={setView}/>}
        {view==="join" && <JoinPage go={setView}/>}
        {(view==="landing"||view==="caregiver"||view==="senior"||view==="family"||view==="meds"||view==="history"||view==="notifications"||view==="assistant"||view==="scan"||view==="profile") && <Landing go={setView}/>}
      </>;
  return <LangCtx.Provider value={{lang,setLang,t}}>{inner}<Toaster richColors/></LangCtx.Provider>;
}

function Landing({go}:{go:(v:View)=>void}){
  const {t,lang}=useLang();
  return <div className="min-h-screen bg-gradient-to-b from-teal-50 via-white to-emerald-50 text-slate-800">
    <header className="max-w-6xl mx-auto flex items-center justify-between p-4">
      <div className="flex items-center gap-2 font-black text-teal-800 text-xl"><span className="bg-teal-600 text-white p-2 rounded-xl"><Pill size={20}/></span> MEDIMATE <span className="text-emerald-600">AI</span></div>
      <div className="flex items-center gap-2 flex-wrap"><LangToggle/><Button variant="ghost" onClick={()=>go("join")}>{t("joinCode")}</Button><Button variant="outline" onClick={()=>go("login")}>{t("login")}</Button><Button className="bg-teal-600 hover:bg-teal-700" onClick={()=>go("signup")}>{t("signup")}</Button></div>
    </header>
    <main className="max-w-6xl mx-auto px-4 py-10 grid lg:grid-cols-2 gap-10 items-center">
      <div>
        <Badge className="bg-emerald-100 text-emerald-800">Smart Medication & Family Care</Badge>
        <h1 className="text-5xl font-black mt-4 leading-tight">{t("hero1")}<br/><span className="text-teal-600">{t("hero2")}</span></h1>
        <p className="mt-4 text-lg text-slate-600">{t("hero_desc")}</p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Button size="lg" className="bg-teal-600 hover:bg-teal-700" onClick={()=>go("signup")}><HeartHandshake className="mr-2"/> {t("start_caregiver")}</Button>
          <Button size="lg" variant="outline" onClick={()=>go("join")}>{t("parent_join_btn")}</Button>
        </div>
        <div className="grid grid-cols-3 gap-3 mt-8 text-center">
          {[["No missed doses","تذكيرات واضحة"],["Family linked","ربط عائلي آمن"],["Arabic voice","مساعد صوتي"]].map(([a,b])=><div key={a} className="bg-white rounded-2xl p-3 shadow-sm border"><div className="font-bold text-sm">{a}</div><div className="text-xs text-slate-500">{b}</div></div>)}
        </div>
      </div>
      <Card className="shadow-xl border-teal-100">
        <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="text-teal-600"/> How MEDIMATE works</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {[[Users,"1. Son creates account & adds Father / Mother"],[ShieldCheck,"2. Parent joins with a one-time family code — no email needed"],[Pill,"3. Son adds meds (or scans a prescription for review)"],[Mic,"4. Parent confirms doses with big buttons or voice"],[Bell,"5. Son sees confirmations & help requests instantly"]].map(([Icon,t]:any)=><div key={t} className="flex gap-3 items-center"><span className="bg-teal-50 text-teal-700 p-2 rounded-full"><Icon size={18}/></span><span className="font-medium">{t}</span></div>)}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-900">Safety: MEDIMATE never changes doses or diagnoses. Always follow your doctor/pharmacist. Confirmations are records, not medical proof.</div>
          <Button className="w-full bg-emerald-600 hover:bg-emerald-700" onClick={()=>go("signup")}>Create your family — free to start</Button>
        </CardContent>
      </Card>
    </main>
    <footer className="text-center text-sm text-slate-400 pb-8">MEDIMATE AI · Your Health, Connected to Your Family · صحّتك متصلة بعائلتك</footer>
  </div>;
}

function AuthPage({mode,go}:{mode:string;go:(v:View)=>void}){
  const {t}=useLang();
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [forgot,setForgot]=useState(false); const [devCode,setDevCode]=useState("");
  const login=trpc.auth.login.useMutation({onSuccess:()=>window.location.reload(), onError:e=>toast.error(errMsg(e))});
  const signup=trpc.auth.signup.useMutation({onSuccess:()=>window.location.reload(), onError:e=>toast.error(errMsg(e))});
  const reset=trpc.auth.forgot.useMutation({onSuccess:d=>{setDevCode((d as any).devCode||""); toast.success("Reset code sent (dev)");}, onError:e=>toast.error(errMsg(e))});
  return <div className="min-h-screen grid place-items-center bg-teal-50 p-4"><div className="w-full max-w-md"><div className="flex justify-end mb-2"><LangToggle/></div><Card className="shadow-xl">
    <CardHeader><CardTitle className="text-center">{mode==="login"?"Welcome back":"Create caregiver account"}</CardTitle><p className="text-center text-sm text-slate-500">MEDIMATE AI — صحّتك متصلة بعائلتك</p></CardHeader>
    <CardContent><form className="space-y-3" onSubmit={e=>{e.preventDefault(); mode==="login"?login.mutate({email,password}):signup.mutate({name,email,password});}}>
      {mode==="signup" && <div><Label>Full name</Label><Input value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Ahmed Hassan"/></div>}
      <div><Label>Email</Label><Input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></div>
      <div><Label>Password</Label><Input type="password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="••••••••"/></div>
      <Button className="w-full bg-teal-600 hover:bg-teal-700" disabled={login.isPending||signup.isPending}>{login.isPending||signup.isPending?"Please wait…":mode==="login"?"Log in":"Create account"}</Button>
    </form>
    {mode==="login" && <div className="mt-3 text-center">
      {!forgot ? <button className="text-sm text-teal-700 underline" onClick={()=>setForgot(true)}>Forgot password?</button> :
      <div className="space-y-2"><p className="text-sm text-slate-600">Enter your email above, then:</p><Button variant="outline" className="w-full" onClick={()=>reset.mutate({email})}>Send reset code</Button>{devCode && <div className="bg-amber-50 border border-amber-200 rounded p-2 text-sm">Dev reset code: <b>{devCode}</b> (production: connect email service)</div>}</div>}
    </div>}
    <p className="text-center text-sm mt-4">{mode==="login"?<>New here? <button className="text-teal-700 underline" onClick={()=>go("signup")}>Sign up</button></>:<>Have an account? <button className="text-teal-700 underline" onClick={()=>go("login")}>Log in</button></>}</p>
    <Button variant="ghost" className="w-full mt-2" onClick={()=>go("landing")}>← {t("back")}</Button>
    <p className="text-center text-xs text-slate-400 mt-2">Parent? <button className="underline text-teal-700" onClick={()=>go("join")}>Join with family code</button> — no email needed</p>
    </CardContent></Card></div></div>;
}

function JoinPage({go}:{go:(v:View)=>void}){
  const {lang}=useLang();
  const [code,setCode]=useState(""); const [name,setName]=useState(""); const [step,setStep]=useState(1); const [preview,setPreview]=useState<any>(null);
  const prev=trpc.family.joinPreview.useQuery({code},{enabled:step===2 && code.length>=4, retry:false});
  const join=trpc.family.join.useMutation({onSuccess:()=>window.location.reload(), onError:e=>toast.error(errMsg(e))});
  useEffect(()=>{ if(prev.data) setPreview(prev.data); },[prev.data]);
  return <div className="min-h-screen grid place-items-center bg-emerald-50 p-4" dir={lang==="ar"?"rtl":"ltr"}><div className="w-full max-w-md"><div className="flex justify-end mb-2"><LangToggle/></div><Card className="shadow-xl">
    <CardHeader><CardTitle className="text-center text-2xl">انضم إلى عائلتك</CardTitle><p className="text-center text-slate-500">Join with Family Code — بدون بريد إلكتروني</p></CardHeader>
    <CardContent className="space-y-4">
      {step===1 && <><div><Label>كود الربط من ابنك</Label><Input dir="ltr" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="XXXX-XXXX" className="text-center text-xl tracking-widest"/></div>
      <Button className="w-full bg-teal-600 text-lg py-6" onClick={()=>{ if(code.length<4) toast.error("أدخل الكود"); else setStep(2);}}>متابعة</Button></>}
      {step===2 && <><div className="bg-teal-50 rounded-xl p-4 text-center">
        {prev.isLoading?<p>جارٍ التحقق من الكود…</p>:prev.isError?<p className="text-red-600">الكود غير صحيح أو منتهٍ. اسأل ابنك عن كود جديد.</p>:<><p className="text-lg">هل تريد الربط مع عائلة</p><p className="text-2xl font-black text-teal-800">{preview?.memberName}</p><p>({preview?.relation})</p></>}
      </div>
      <div><Label>ما اسمك؟</Label><Input value={name} onChange={e=>setName(e.target.value)} placeholder="الاسم الكامل"/></div>
      <div className="flex gap-2"><Button variant="outline" className="flex-1 py-5" onClick={()=>setStep(1)}>رجوع</Button>
      <Button className="flex-1 bg-emerald-600 py-5 text-lg" disabled={!preview||name.length<2||join.isPending} onClick={()=>join.mutate({code,name})}>موافقة وربط ✓</Button></div></>}
      <Button variant="ghost" className="w-full" onClick={()=>go("landing")}>← الرئيسية</Button>
    </CardContent></Card></div></div>;
}

/* ---------------- Caregiver ---------------- */
function CaregiverApp({view,setView,onLogout}:{view:View;setView:(v:View)=>void;onLogout:()=>void}){
  const {t}=useLang();
  const dash=trpc.dashboard.caregiver.useQuery(undefined,{refetchInterval:15000});
  const utils=trpc.useUtils();
  const nav:[View,string,any][]=[["caregiver",t("nav_caregiver"),Pill],["family",t("nav_family"),Users],["meds",t("nav_meds"),Plus],["history",t("nav_history"),Clock],["notifications",t("nav_notifications"),Bell],["assistant",t("nav_assistant"),Sparkles],["scan",t("nav_scan"),ScanLine],["profile",t("nav_profile"),ShieldCheck]];
  const alertsOpen=(dash.data?.alerts||[]).filter((a:any)=>a.status==="open").length;
  return <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
    <aside className="lg:w-64 bg-white border-b lg:border-r lg:min-h-screen p-4 flex lg:flex-col gap-2 overflow-x-auto">
      <div className="flex items-center gap-2 font-black text-teal-800 text-lg shrink-0"><span className="bg-teal-600 text-white p-2 rounded-xl"><Pill size={18}/></span> MEDIMATE AI</div>
      <p className="text-xs text-slate-400 hidden lg:block">Your Health, Connected to Your Family</p>
      <nav className="flex lg:flex-col gap-1 lg:mt-4">
        {nav.map(([v,label,Icon])=><button key={v} onClick={()=>setView(v)} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${view===v?"bg-teal-600 text-white":"hover:bg-teal-50 text-slate-700"}`}><Icon size={16}/>{label}{v==="notifications"&&alertsOpen>0&&<Badge className="bg-red-500">{alertsOpen}</Badge>}</button>)}
      </nav>
      <div className="lg:mt-auto flex lg:flex-col items-center gap-2"><LangToggle/><Button variant="ghost" className="text-red-600" onClick={onLogout}><LogOut size={16} className="mr-2"/>{t("logout")}</Button></div>
    </aside>
    <main className="flex-1 p-4 lg:p-6 max-w-6xl mx-auto w-full">
      {dash.isLoading && <p className="text-slate-500">Loading your family dashboard…</p>}
      {dash.isError && <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-800">Could not load data: {errMsg(dash.error)} <Button size="sm" onClick={()=>dash.refetch()}>Retry</Button></div>}
      {dash.data && view==="caregiver" && <CaregiverDash data={dash.data} go={setView} refresh={()=>utils.dashboard.caregiver.invalidate()}/>}
      {dash.data && view==="family" && <FamilyPage data={dash.data} refresh={()=>{utils.dashboard.caregiver.invalidate();}}/>}
      {dash.data && view==="meds" && <MedsPage data={dash.data} refresh={()=>utils.dashboard.caregiver.invalidate()}/>}
      {dash.data && view==="history" && <HistoryPage data={dash.data}/>}
      {dash.data && view==="notifications" && <NotificationsPage data={dash.data} refresh={()=>utils.dashboard.caregiver.invalidate()}/>}
      {view==="assistant" && <AssistantPage/>}
      {view==="scan" && <ScanPage data={dash.data} refresh={()=>utils.dashboard.caregiver.invalidate()}/>}
      {view==="profile" && <ProfilePage onLogout={onLogout}/>}
    </main>
  </div>;
}

function statusBadge(s:string){
  const map:any={confirmed:"bg-emerald-600",awaiting:"bg-amber-500",reminder_sent:"bg-blue-600",alert_sent:"bg-red-600",snoozed:"bg-slate-400"};
  const label:any={confirmed:"Confirmed ✓",awaiting:"Awaiting",reminder_sent:"Reminder sent",alert_sent:"Alert sent",snoozed:"Snoozed"};
  return <Badge className={map[s]||"bg-slate-400"}>{label[s]||s}</Badge>;
}
function CaregiverDash({data,go,refresh}:{data:any;go:(v:View)=>void;refresh:()=>void}){
  const {t}=useLang();
  const today=new Date().toISOString().slice(0,10); const logs=data.todayLogs.filter((l:any)=>l.scheduledDate===today);
  const confirmed=logs.filter((l:any)=>l.status==="confirmed").length; const pending=logs.length-confirmed;
  const remind=trpc.confirm.remind.useMutation({onSuccess:()=>{toast.success("Reminder sent to parent"); refresh();}});
  const nameOf=(id:number)=>data.members.find((m:any)=>m.id===id)?.name||"—";
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-black text-slate-800">{t("dash_title")}</h1><p className="text-slate-500">Today · {today} · Real data from your family</p></div>
    <div className="flex gap-2"><Button className="bg-teal-600" onClick={()=>go("meds")}><Plus size={16} className="mr-1"/>Add medication</Button><Button variant="outline" onClick={()=>go("family")}><Users size={16} className="mr-1"/>Add parent</Button></div></div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[[data.members.length,t("dash_members")],[logs.length,t("dash_today")],[confirmed,t("dash_confirmed")],[pending,t("dash_awaiting")]].map(([n,l]:any)=><Card key={l}><CardContent className="p-4 text-center"><div className="text-3xl font-black text-teal-700">{n}</div><div className="text-sm text-slate-500">{l}</div></CardContent></Card>)}
    </div>
    {data.alerts.filter((a:any)=>a.status==="open").length>0 && <Card className="border-red-300 bg-red-50"><CardContent className="p-4 flex justify-between items-center"><span className="font-bold text-red-800">⚠ {data.alerts.filter((a:any)=>a.status==="open").length} open help request(s) from family</span><Button size="sm" className="bg-red-600" onClick={()=>go("notifications")}>View alerts</Button></CardContent></Card>}
    <div className="grid lg:grid-cols-2 gap-4">
      <Card><CardHeader><CardTitle>{t("dash_todayDoses")}</CardTitle></CardHeader><CardContent className="space-y-2">
        {logs.length===0?<p className="text-slate-500 text-sm">No doses scheduled today. Add a medication to create today's schedule.</p>:logs.sort((a:any,b:any)=>a.scheduledTime.localeCompare(b.scheduledTime)).map((l:any)=><div key={l.id} className="flex items-center justify-between border rounded-xl p-3 bg-white">
          <div><div className="font-bold">{l.medName} <span className="text-slate-400 font-normal text-sm">{nameOf(l.familyMemberId)}</span></div><div className="text-sm text-slate-500">⏰ {l.scheduledTime}{l.confirmedAt?` · confirmed ${new Date(l.confirmedAt).toLocaleTimeString()}`:""}</div></div>
          <div className="flex items-center gap-2">{statusBadge(l.status)}{l.status!=="confirmed"&&<Button size="sm" variant="outline" onClick={()=>remind.mutate({logId:l.id})}><Bell size={14} className="mr-1"/>Remind</Button>}</div></div>)}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t("dash_family")}</CardTitle></CardHeader><CardContent className="space-y-3">
        {data.members.length===0?<p className="text-slate-500 text-sm">No family members yet — add Father or Mother, then share their one-time code.</p>:data.members.map((m:any)=>{ const ml=logs.filter((l:any)=>l.familyMemberId===m.id); const last=ml.filter((l:any)=>l.confirmedAt).sort((a:any,b:any)=>new Date(b.confirmedAt).getTime()-new Date(a.confirmedAt).getTime())[0];
          return <div key={m.id} className="flex justify-between items-center border rounded-xl p-3"><div><div className="font-bold capitalize">{m.relation}: {m.name}</div><div className="text-sm text-slate-500">{m.seniorUserId?"✓ Linked on their phone":"Not linked yet — create a code in Family"}<br/>Last confirmation: {last?`${last.medName} at ${new Date(last.confirmedAt).toLocaleTimeString()}`:"none today"}</div></div><Badge variant="secondary">{ml.filter((l:any)=>l.status==="confirmed").length}/{ml.length} today</Badge></div>;})}
        <Button variant="outline" className="w-full" onClick={()=>go("assistant")}><Sparkles size={16} className="mr-2"/>Ask AI about today</Button>
      </CardContent></Card>
    </div>
  </div>;
}

function FamilyPage({data,refresh}:{data:any;refresh:()=>void}){
  const [name,setName]=useState(""); const [relation,setRelation]=useState<"father"|"mother"|"other">("father"); const [code,setCode]=useState("");
  const add=trpc.family.add.useMutation({onSuccess:()=>{toast.success("Added"); setName(""); refresh();},onError:e=>toast.error(errMsg(e))});
  const invite=trpc.family.createInvite.useMutation({onSuccess:d=>{setCode(d.code); toast.success("Code created — share it now (30 min)");},onError:e=>toast.error(errMsg(e))});
  const unlink=trpc.family.unlink.useMutation({onSuccess:()=>{toast.success("Unlinked"); refresh();}});
  const remove=trpc.family.remove.useMutation({onSuccess:()=>{toast.success("Removed"); refresh();}});
  return <div className="space-y-5"><h1 className="text-3xl font-black">Family Management</h1>
    <Card><CardHeader><CardTitle>Add Father / Mother</CardTitle></CardHeader><CardContent>
      <div className="flex flex-wrap gap-2"><Input className="flex-1 min-w-[180px]" placeholder="Name — e.g. Hassan Ali" value={name} onChange={e=>setName(e.target.value)}/>
      <select className="border rounded-md px-3" value={relation} onChange={e=>setRelation(e.target.value as any)}><option value="father">Father</option><option value="mother">Mother</option><option value="other">Other</option></select>
      <Button className="bg-teal-600" disabled={add.isPending||name.length<2} onClick={()=>add.mutate({name,relation})}><Plus size={16} className="mr-1"/>Add</Button></div>
      <p className="text-sm text-slate-500 mt-2">No email needed for parents — they'll join with a one-time code.</p></CardContent></Card>
    {code && <Card className="border-emerald-400 bg-emerald-50"><CardContent className="p-5 text-center"><div className="text-sm text-emerald-800">Share this code with your parent now (expires in 30 minutes, single use):</div><div className="text-4xl font-black tracking-widest my-2" dir="ltr">{code}</div><Button variant="outline" onClick={()=>{navigator.clipboard?.writeText(code); toast.success("Copied");}}>Copy code</Button></CardContent></Card>}
    <div className="grid md:grid-cols-2 gap-3">{data.members.map((m:any)=><Card key={m.id}><CardContent className="p-4">
      <div className="flex justify-between"><div><div className="font-black capitalize text-lg">{m.relation}: {m.name}</div><div className="text-sm text-slate-500">{m.seniorUserId?"✓ Linked — has own secure session":"Not linked yet"}</div></div></div>
      <div className="flex flex-wrap gap-2 mt-3">
        <Button size="sm" className="bg-emerald-600" onClick={()=>invite.mutate({memberId:m.id})} disabled={invite.isPending}>Generate join code</Button>
        {m.seniorUserId && <Button size="sm" variant="outline" onClick={()=>unlink.mutate({memberId:m.id})}>Unlink</Button>}
        <Button size="sm" variant="ghost" className="text-red-600" onClick={()=>{if(confirm("Remove this family member and their medications?")) remove.mutate({memberId:m.id});}}><Trash2 size={14}/>Remove</Button>
      </div></CardContent></Card>)}</div>
  </div>;
}

function MedsPage({data,refresh}:{data:any;refresh:()=>void}){
  const [form,setForm]=useState<any>({familyMemberId:"",name:"",strength:"",dose:"",instructions:"",times:"08:00",startDate:new Date().toISOString().slice(0,10),endDate:"",imageUrl:""});
  const [editId,setEditId]=useState<number|null>(null);
  const create=trpc.meds.create.useMutation({onSuccess:()=>{toast.success("Medication saved"); refresh();},onError:e=>toast.error(errMsg(e))});
  const update=trpc.meds.update.useMutation({onSuccess:()=>{toast.success("Updated"); setEditId(null); refresh();},onError:e=>toast.error(errMsg(e))});
  const remove=trpc.meds.remove.useMutation({onSuccess:()=>{toast.success("Deleted"); refresh();}});
  const nameOf=(id:number)=>data.members.find((m:any)=>m.id===id)?.name||"—";
  const submit=()=>{ const times=form.times.split(",").map((s:string)=>s.trim()).filter(Boolean);
    if(editId) update.mutate({id:editId,name:form.name,strength:form.strength,dose:form.dose,instructions:form.instructions,times,startDate:form.startDate,endDate:form.endDate||null,imageUrl:form.imageUrl});
    else create.mutate({familyMemberId:Number(form.familyMemberId),name:form.name,strength:form.strength,dose:form.dose,instructions:form.instructions,times,startDate:form.startDate,endDate:form.endDate||undefined,imageUrl:form.imageUrl}); };
  return <div className="space-y-5"><h1 className="text-3xl font-black">Medication Management</h1>
    <Card><CardHeader><CardTitle>{editId?"Edit medication":"Add medication"}</CardTitle></CardHeader><CardContent>
      <div className="grid md:grid-cols-2 gap-3">
        <div><Label>Family member *</Label><select className="w-full border rounded-md px-3 py-2" value={form.familyMemberId} onChange={e=>setForm({...form,familyMemberId:e.target.value})}><option value="">Select…</option>{data.members.map((m:any)=><option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}</select></div>
        <div><Label>Medicine name *</Label><Input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="As written on prescription"/></div>
        <div><Label>Strength</Label><Input value={form.strength} onChange={e=>setForm({...form,strength:e.target.value})} placeholder="e.g. 500 mg"/></div>
        <div><Label>Dose (from prescription)</Label><Input value={form.dose} onChange={e=>setForm({...form,dose:e.target.value})} placeholder="e.g. 1 tablet"/></div>
        <div><Label>Times (comma separated)</Label><Input value={form.times} onChange={e=>setForm({...form,times:e.target.value})} placeholder="08:00, 20:00"/></div>
        <div className="grid grid-cols-2 gap-2"><div><Label>Start</Label><Input type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></div><div><Label>End (optional)</Label><Input type="date" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></div></div>
        <div className="md:col-span-2"><Label>Doctor / pharmacist instructions</Label><Input value={form.instructions} onChange={e=>setForm({...form,instructions:e.target.value})} placeholder="e.g. After food"/></div>
        <div className="md:col-span-2"><Label>Image URL (optional)</Label><Input value={form.imageUrl} onChange={e=>setForm({...form,imageUrl:e.target.value})} placeholder="https://…"/></div>
      </div>
      <div className="flex gap-2 mt-4"><Button className="bg-teal-600" disabled={!form.name||!form.familyMemberId||create.isPending||update.isPending} onClick={submit}>{editId?"Save changes":"Add medication"}</Button>{editId&&<Button variant="outline" onClick={()=>setEditId(null)}>Cancel edit</Button>}</div>
      <p className="text-xs text-slate-400 mt-2">MEDIMATE never changes doses automatically — times are exactly what you enter.</p>
    </CardContent></Card>
    <div className="space-y-2">{data.meds.length===0?<p className="text-slate-500">No medications yet.</p>:data.meds.map((m:any)=><Card key={m.id}><CardContent className="p-4 flex flex-wrap justify-between gap-2 items-center">
      <div><div className="font-bold">{m.name} {m.strength&&<span className="text-slate-400 font-normal">{m.strength}</span>}</div><div className="text-sm text-slate-500">{nameOf(m.familyMemberId)} · {m.dose||""} · {m.timesJson} · from {m.startDate}{m.instructions?` · ${m.instructions}`:""}</div></div>
      <div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>{setEditId(m.id); setForm({familyMemberId:m.familyMemberId,name:m.name,strength:m.strength||"",dose:m.dose||"",instructions:m.instructions||"",times:JSON.parse(m.timesJson).join(", "),startDate:m.startDate,endDate:m.endDate||"",imageUrl:m.imageUrl||""}); window.scrollTo({top:0,behavior:"smooth"});}}>Edit</Button>
      <Button size="sm" variant="ghost" className="text-red-600" onClick={()=>{if(confirm("Delete this medication? History is kept.")) remove.mutate({id:m.id});}}><Trash2 size={14}/></Button></div>
    </CardContent></Card>)}</div>
  </div>;
}

function HistoryPage({data}:{data:any}){
  const [q,setQ]=useState("");
  const rows=(data.history||[]).filter((l:any)=>!q||l.medName.toLowerCase().includes(q.toLowerCase()));
  const nameOf=(id:number)=>data.members.find((m:any)=>m.id===id)?.name||"—";
  return <div className="space-y-4"><h1 className="text-3xl font-black">Medication History</h1>
    <Input placeholder="Search medicine…" value={q} onChange={e=>setQ(e.target.value)} className="max-w-sm"/>
    <Card><CardContent className="p-0 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-teal-50 text-left"><th className="p-3">Medicine</th><th className="p-3">For</th><th className="p-3">Scheduled</th><th className="p-3">Status</th><th className="p-3">Confirmed</th><th className="p-3">By</th></tr></thead>
    <tbody>{rows.length===0?<tr><td colSpan={6} className="p-4 text-slate-500">No history yet — today's schedule appears here after you add medications.</td></tr>:rows.map((l:any)=><tr key={l.id} className="border-t"><td className="p-3 font-medium">{l.medName}</td><td className="p-3">{nameOf(l.familyMemberId)}</td><td className="p-3">{l.scheduledDate} {l.scheduledTime}</td><td className="p-3">{statusBadge(l.status)}</td><td className="p-3">{l.confirmedAt?new Date(l.confirmedAt).toLocaleString():"—"}</td><td className="p-3">{l.confirmedBy||"—"}</td></tr>)}</tbody></table></CardContent></Card>
  </div>;
}

function NotificationsPage({data,refresh}:{data:any;refresh:()=>void}){
  const respond=trpc.alerts.respond.useMutation({onSuccess:()=>{toast.success("Marked responded"); refresh();}});
  const markRead=trpc.alerts.markRead.useMutation({onSuccess:()=>refresh()});
  const nameOf=(id:number)=>data.members.find((m:any)=>m.id===id)?.name||"Family";
  return <div className="space-y-4"><h1 className="text-3xl font-black">Alerts & Help Requests</h1>
    {(data.alerts||[]).length===0?<Card><CardContent className="p-6 text-slate-500">No alerts yet. When your parent taps “I need help”, it appears here.</CardContent></Card>:
    data.alerts.map((a:any)=><Card key={a.id} className={a.status==="open"?"border-red-300":""}><CardContent className="p-4 flex flex-wrap justify-between gap-2 items-center">
      <div><div className="font-bold">{nameOf(a.familyMemberId)} — {a.type==="help"?"Help request":"Reminder"}</div><div className="text-slate-600">{a.message}</div><div className="text-xs text-slate-400">{new Date(a.createdAt).toLocaleString()} · Status: {a.status}{a.respondedAt?` · responded ${new Date(a.respondedAt).toLocaleString()}`:""}</div></div>
      <div className="flex gap-2">{a.status==="open"&&<><Button size="sm" variant="outline" onClick={()=>markRead.mutate({alertId:a.id})}>Mark read</Button><Button size="sm" className="bg-emerald-600" onClick={()=>respond.mutate({alertId:a.id})}>Responded ✓</Button></>}</div>
    </CardContent></Card>)}
  </div>;
}

function AssistantPage(){
  const [q,setQ]=useState(""); const [msgs,setMsgs]=useState<{role:string;content:string}[]>([]);
  const hist=trpc.assistant.history.useQuery(undefined,{retry:false});
  useEffect(()=>{ if(hist.data) setMsgs(hist.data.map((m:any)=>({role:m.role,content:m.content}))); },[hist.data?.length]);
  const ask=trpc.assistant.ask.useMutation({onSuccess:d=>setMsgs(m=>[...m,{role:"assistant",content:d.answer}]), onError:e=>setMsgs(m=>[...m,{role:"assistant",content:"Error: "+errMsg(e)}])});
  const send=(t:string)=>{ if(!t.trim())return; setMsgs(m=>[...m,{role:"user",content:t}]); setQ(""); ask.mutate({question:t}); };
  const {listening,toggle}=useSpeech(t=>send(t));
  const suggestions=["هل أبي أكد تناول جميع أدويته اليوم؟","ما الأدوية التي لم يتم تأكيدها اليوم؟","ما الدواء القادم؟","هل أرسل أحد طلب مساعدة؟","اعرض ملخص اليوم"];
  return <div className="space-y-4"><h1 className="text-3xl font-black flex items-center gap-2"><Sparkles className="text-teal-600"/> MEDIMATE AI Assistant</h1>
    <p className="text-sm text-slate-500">Answers only from your linked family's real data. No diagnosis, no dose changes. If data is missing, it will say so.</p>
    <div className="flex flex-wrap gap-2">{suggestions.map(s=><button key={s} onClick={()=>send(s)} className="bg-teal-50 border border-teal-200 rounded-full px-3 py-1 text-sm hover:bg-teal-100">{s}</button>)}</div>
    <Card><CardContent className="p-4 space-y-3 max-h-[55vh] overflow-y-auto">
      {msgs.length===0&&<p className="text-slate-400 text-sm">Ask: “Did Dad confirm all his meds today?” / «ما الدواء القادم؟»</p>}
      {msgs.map((m,i)=><div key={i} className={`flex ${m.role==="user"?"justify-end":"justify-start"}`}><div className={`max-w-[85%] rounded-2xl px-4 py-2 whitespace-pre-wrap ${m.role==="user"?"bg-teal-600 text-white":"bg-slate-100"}`}>{m.content}{m.role==="assistant"&&<button className="ml-2 align-middle" onClick={()=>speak(m.content)} title="Listen"><Volume2 size={16}/></button>}</div></div>)}
      {ask.isPending&&<p className="text-sm text-slate-400">Assistant is checking your family data…</p>}
    </CardContent></Card>
    <div className="flex gap-2"><Button variant={listening?"destructive":"outline"} onClick={toggle} aria-label="Voice input">{listening?<MicOff/>:<Mic/>}</Button>
    <Input value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send(q)} placeholder="Ask about your family… / اسأل عن عائلتك"/>
    <Button className="bg-teal-600" disabled={ask.isPending} onClick={()=>send(q)}><Send size={16}/></Button></div>
  </div>;
}

function ScanPage({data,refresh}:{data:any;refresh:()=>void}){
  const [kind,setKind]=useState<"prescription"|"medicine">("prescription");
  const [img,setImg]=useState(""); const [result,setResult]=useState<any>(null); const [memberId,setMemberId]=useState("");
  const [items,setItems]=useState<any[]>([]);
  const analyze=trpc.scan.analyze.useMutation({onSuccess:d=>{setResult(d); if(d.parsed?.items) setItems(d.parsed.items.map((i:any)=>({...i,times:"08:00"})));}, onError:e=>toast.error(errMsg(e))});
  const save=trpc.scan.savePrescription.useMutation({onSuccess:d=>{toast.success(`Saved ${d.saved} medication(s)`); refresh();}, onError:e=>toast.error(errMsg(e))});
  const onFile=(f:File)=>{ const r=new FileReader(); r.onload=()=>setImg(r.result as string); r.readAsDataURL(f); };
  const useCamera=async()=>{ try{ const s=await navigator.mediaDevices.getUserMedia({video:true}); const v=document.createElement("video"); v.srcObject=s; await v.play(); const c=document.createElement("canvas"); c.width=v.videoWidth||640; c.height=v.videoHeight||480; c.getContext("2d")?.drawImage(v,0,0); setImg(c.toDataURL("image/jpeg")); s.getTracks().forEach(t=>t.stop()); }catch{ toast.error("Camera unavailable — please upload an image instead."); } };
  return <div className="space-y-4"><h1 className="text-3xl font-black">Prescription OCR & Medicine Scanner</h1>
    <div className="flex gap-2"><Button variant={kind==="prescription"?"default":"outline"} className={kind==="prescription"?"bg-teal-600":""} onClick={()=>setKind("prescription")}>Prescription (Rx)</Button><Button variant={kind==="medicine"?"default":"outline"} className={kind==="medicine"?"bg-teal-600":""} onClick={()=>setKind("medicine")}>Medicine pack</Button></div>
    <Card><CardContent className="p-4 space-y-3">
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={useCamera}><Camera size={16} className="mr-2"/>Take photo</Button>
      <label className="inline-flex items-center gap-2 border rounded-md px-3 py-2 cursor-pointer hover:bg-slate-50"><Upload size={16}/>Upload image<input type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&onFile(e.target.files[0])}/></label></div>
      {img&&<img src={img} alt="Scan" className="max-h-64 rounded-xl border object-contain"/>}
      <Button className="bg-teal-600" disabled={!img||analyze.isPending} onClick={()=>analyze.mutate({imageDataUrl:img,kind})}>{analyze.isPending?"Analyzing… (AI vision)":"Analyze with AI"}</Button>
      {result?.error&&<div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">{result.error}</div>}
      {result?.parsed&&<div className="space-y-3">
        <div className="flex items-center gap-2"><Badge className="bg-teal-600">Confidence: {result.parsed.confidence ?? "—"}%</Badge><span className="text-sm text-slate-500">Review carefully — unclear words are not guessed. Nothing is saved until you confirm.</span></div>
        {result.parsed.recognizedName&&<div className="bg-slate-50 rounded-xl p-3">Recognized: <b>{result.parsed.recognizedName}</b> {result.parsed.strength||""}<br/><span className="text-sm text-slate-500">{result.parsed.matchNote||""}</span></div>}
        {items.length>0&&<><div><Label>Save for family member</Label><select className="w-full border rounded-md px-3 py-2 mt-1" value={memberId} onChange={e=>setMemberId(e.target.value)}><option value="">Select…</option>{(data?.members||[]).map((m:any)=><option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        {items.map((it,i)=><div key={i} className="grid md:grid-cols-4 gap-2 border rounded-xl p-3">
          <Input value={it.name} onChange={e=>{const c=[...items]; c[i].name=e.target.value; setItems(c);}} placeholder="Name"/>
          <Input value={it.strength||""} onChange={e=>{const c=[...items]; c[i].strength=e.target.value; setItems(c);}} placeholder="Strength"/>
          <Input value={it.dose||""} onChange={e=>{const c=[...items]; c[i].dose=e.target.value; setItems(c);}} placeholder="Dose"/>
          <Input value={it.times} onChange={e=>{const c=[...items]; c[i].times=e.target.value; setItems(c);}} placeholder="08:00, 20:00"/>
          <Input className="md:col-span-4" value={it.instructions||""} onChange={e=>{const c=[...items]; c[i].instructions=e.target.value; setItems(c);}} placeholder="Instructions"/>
        </div>)}
        <Button className="bg-emerald-600" disabled={!memberId||save.isPending} onClick={()=>save.mutate({familyMemberId:Number(memberId),items:items.map(i=>({...i,times:i.times.split(",").map((s:string)=>s.trim()).filter(Boolean)}))})}>✓ Confirm & save reviewed medications</Button></>}
        {result.parsed.notes&&<p className="text-sm text-slate-500">{result.parsed.notes}</p>}
      </div>}
      <p className="text-xs text-slate-400">Image recognition never proves a medicine/dose is correct — when in doubt, check with the pharmacist and review manually.</p>
    </CardContent></Card>
  </div>;
}

function ProfilePage({onLogout}:{onLogout:()=>void}){
  const me=trpc.auth.me.useQuery();
  return <div className="space-y-4"><h1 className="text-3xl font-black">Profile & Settings</h1>
  <Card><CardContent className="p-5 space-y-2"><div><b>Name:</b> {me.data?.name}</div><div><b>Email:</b> {me.data?.email}</div><div><b>Role:</b> Caregiver (main account)</div>
  <div className="text-sm text-slate-500">Data is stored in the cloud database (not just this device). Parents have separate secure sessions via family codes.</div>
  <Button variant="destructive" onClick={onLogout}><LogOut size={16} className="mr-2"/>Log out</Button></CardContent></Card></div>;
}


/* ===== Continuous voice reminder (Egyptian dialect) ===== */
function tookPhrasesAr(raw:string){
  const t = (raw||"").replace(/[ً-ٰٟ]/g,"").replace(/إ|أ|آ/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي");
  return /خدت|اخدت|اخذت|شربت|بلعت|تناولت|خدت|اخدته|خدته/.test(t) || /خدت الدوا|خدت الدواء|شربت الدوا|بلعت الدوا/.test(t) || /(ايوه|ايوا|اه|نعم|تمام|خلاص|حاضر).{0,12}(خدت|اخدت|شربت|بلعت)/.test(t);
}
function VoiceAlertLoop({active, medName, scheduledTime, rate, lang, onTook, onStop}:{
  active:boolean; medName:string; scheduledTime:string; rate:number; lang:Lang;
  onTook:()=>void; onStop:()=>void;
}){
  const { t } = useLang();
  const aliveRef = useRef(false);
  const speakingRef = useRef(false);
  const recRef = useRef<any>(null);
  const timersRef = useRef<any[]>([]);
  const idxRef = useRef(0);
  const [hearing, setHearing] = useState(false);
  const [repeatCount, setRepeatCount] = useState(0);
  const [voiceUsed, setVoiceUsed] = useState("");
  const [phase, setPhase] = useState<"speaking"|"listening">("speaking");

  // Always Arabic, Egyptian dialect, starting with the exact reminder the family asked for.
  const phrases = [
    `معاد الدوا بتاعك دلوقتي يا حاج! خد ${medName}، معاده الساعة ${scheduledTime}. خدته؟`,
    `معاد الدوا بتاعك دلوقتي. يلا يا حاج، خد ${medName} وقول خدته.`,
    `لسه ما خدتش ${medName}؟ معاد الدوا بتاعك دلوقتي، خده وقول خدته.`,
    `فكّرك تاني: معاد الدوا بتاعك دلوقتي، ${medName} الساعة ${scheduledTime}. خدته؟`,
    `يا حاج ما تنساش الدوا. معاد الدوا بتاعك دلوقتي، خد ${medName} وقول خدته.`,
    `خدت ${medName} ولا لسه؟ معاد الدوا بتاعك دلوقتي. لو خدته قول خدته.`,
  ];

  const later = (fn: () => void, ms: number) => { const id = setTimeout(fn, ms); timersRef.current.push(id); return id; };
  const clearTimers = () => { timersRef.current.forEach(clearTimeout); timersRef.current = []; };
  const stopRec = () => { try { recRef.current?.stop(); } catch {} recRef.current = null; setHearing(false); };
  const finishTook = () => {
    aliveRef.current = false; clearTimers(); speakingRef.current = false;
    try { speechSynthesis.cancel(); } catch {}
    stopRec(); onTook();
  };

  const listenWindow = (ms: number, done: () => void) => {
    setPhase("listening");
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { later(done, ms); return; }
    let finished = false;
    const finish = () => { if (finished) return; finished = true; stopRec(); done(); };
    later(finish, ms); // timer-driven: always advances even if recognition stalls
    const start = () => {
      if (finished || !aliveRef.current || speakingRef.current) return;
      try {
        const r = new SR();
        r.lang = "ar-EG"; r.continuous = true; r.interimResults = true;
        r.onresult = (e: any) => {
          if (speakingRef.current || !aliveRef.current) return;
          let heard = "";
          for (let k = e.resultIndex; k < e.results.length; k++) heard += e.results[k][0].transcript + " ";
          const txt = heard.trim(); if (!txt) return;
          if (tookPhrasesAr(txt)) finishTook();
        };
        r.onerror = () => {};
        r.onend = () => { setHearing(false); if (!finished && aliveRef.current && !speakingRef.current) later(start, 250); };
        recRef.current = r; r.start(); setHearing(true);
      } catch { later(start, 500); }
    };
    start();
  };

  useEffect(() => {
    if (!active) return;
    aliveRef.current = true; idxRef.current = 0;
    primeVoices();
    const speakNext = () => {
      if (!aliveRef.current) return;
      const phrase = phrases[idxRef.current % phrases.length];
      idxRef.current++; setRepeatCount(idxRef.current);
      speakingRef.current = true; setPhase("speaking"); stopRec(); // mic OFF while speaking
      try { speechSynthesis.cancel(); } catch {}
      const used = speakArabicOnce(phrase, rate, () => {
        speakingRef.current = false;
        if (!aliveRef.current) return;
        // brief listening moment, then next phrase immediately — back-to-back, no long gaps
        listenWindow(1800, () => { if (aliveRef.current) later(speakNext, 150); });
      });
      setVoiceUsed(used);
    };
    // If device voices have not loaded yet, give them a brief chance (max ~1.2s), then speak.
    let waited = 0;
    const kick = () => { if (!aliveRef.current) return; if (!pickArabicVoice() && waited < 1200) { waited += 200; later(kick, 200); return; } speakNext(); };
    later(kick, 50);
    return () => { aliveRef.current = false; clearTimers(); stopRec(); speakingRef.current = false; try { speechSynthesis.cancel(); } catch {} };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, medName]);

  const manualStop = () => { aliveRef.current = false; clearTimers(); speakingRef.current = false; stopRec(); try { speechSynthesis.cancel(); } catch {} onStop(); };
  if (!active) return null;
  return <div className="bg-red-600 text-white rounded-3xl p-5 shadow-xl border-4 border-red-300">
    <div className="text-3xl font-black">🔔 معاد الدوا بتاعك دلوقتي — {medName} <span className="text-xl font-bold opacity-80">(×{repeatCount})</span></div>
    <p className="text-xl mt-1 opacity-95">{phase === "listening" ? t("senior_hearing") : t("senior_alert_hint")}</p>
    <p className="text-lg mt-1 opacity-80">{voiceUsed.startsWith("voice:") ? `صوت عربي: ${voiceUsed.slice(6)}` : voiceUsed === "google-ar" ? "صوت عربي (جوجل)" : ""}</p>
    <p className="text-2xl font-bold mt-2 bg-white/20 rounded-2xl px-4 py-2 inline-block">{t("senior_or_say")}</p>
    <div className="flex gap-3 mt-4">
      <Button className="bg-emerald-500 hover:bg-emerald-600 text-2xl py-6 px-6 rounded-2xl font-black flex-1" onClick={finishTook}>{t("senior_took")}</Button>
      <Button variant="outline" className="bg-white text-red-700 text-xl py-6 rounded-2xl font-bold" onClick={manualStop}>{t("senior_alert_stop")}</Button>
    </div>
  </div>;
}

/* ---------------- Senior ---------------- */

/* ===== Senior medicine photo check ===== */
function SeniorMedicineCheck({onTook, rate}: { onTook: (medName: string) => void; rate: number }){
  const { t, lang } = useLang();
  const [img, setImg] = useState("");
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<any>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const analyze = trpc.scan.analyze.useMutation();
  const stopCamera = () => { try{ streamRef.current?.getTracks().forEach((x:any)=>x.stop()); }catch{} setCameraOn(false); };
  useEffect(()=>()=>stopCamera(),[]);
  const openCamera = async () => {
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if(videoRef.current){ videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCameraOn(true);
    }catch{ toast.error(lang==="ar" ? "الكاميرا مش متاحة — ارفع صورة من التليفون بدل كده." : "Camera unavailable — please upload a photo instead."); }
  };
  const snap = () => {
    const v = videoRef.current; if(!v) return;
    const c = document.createElement("canvas"); c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
    c.getContext("2d")?.drawImage(v, 0, 0);
    setImg(c.toDataURL("image/jpeg")); stopCamera();
  };
  const onFile = (f: File) => { const r = new FileReader(); r.onload = () => setImg(r.result as string); r.readAsDataURL(f); };
  const runCheck = async () => {
    if(!img) return; setBusy(true); setResult(null);
    try{
      const d:any = await analyze.mutateAsync({ imageDataUrl: img, kind: "medicine" });
      setResult(d);
      const v = d.verified; const pr = d.parsed;
      let msg = "";
      if(d.error){ msg = t("senior_check_err"); }
      else if(v){
        if(!v.inList) msg = lang==="ar" ? `الدواء اللي في الصورة اسمه ${pr?.recognizedName || "مش واضح"}. الدواء ده مش في قايمتك يا حاج. ما تاخدوش قبل ما تسأل ابنك أو الصيدلي.` : `The medicine in the photo is ${pr?.recognizedName || "unclear"}. It is NOT on your list. Don't take it before asking your son or pharmacist.`;
        else if(v.takenToday) msg = lang==="ar" ? `أيوه يا حاج، ${v.matchedName} في قايمتك، وانت خدته النهارده خلاص${v.confirmedTime?`، جرعة الساعة ${v.confirmedTime}`:""}. برافو عليك.` : `Yes — ${v.matchedName} is on your list, and you already took it today${v.confirmedTime?` (the ${v.confirmedTime} dose)`:""}. Well done.`;
        else msg = lang==="ar" ? `${v.matchedName} في قايمتك فعلاً، بس لسه ما خدتوش النهارده${v.nextTime?`، معاده الساعة ${v.nextTime}`:""}.` : `${v.matchedName} IS on your list, but you haven't taken it yet today${v.nextTime?` — due at ${v.nextTime}`:""}.`;
      } else if(pr?.recognizedName){
        msg = lang==="ar" ? `اللي شفناه في الصورة: ${pr.recognizedName}. مش متأكدين أوي، اسأل ابنك قبل ما تاخد حاجة.` : `We saw: ${pr.recognizedName}. Not fully sure — ask your son before taking anything.`;
      }
      if(msg) speak(msg, rate);
    }catch(e:any){ setResult({ error: errMsg(e) }); speak(t("senior_check_err"), rate); }
    finally{ setBusy(false); }
  };
  const v = result?.verified; const pr = result?.parsed;
  return <Card className="border-2 border-emerald-400 shadow-lg"><CardContent className="p-4 space-y-3">
    <h3 className="text-2xl font-black">📷 {t("senior_check_title")}</h3>
    <p className="text-lg text-slate-600">{t("senior_check_hint")}</p>
    {cameraOn && <video ref={videoRef} playsInline muted className="w-full rounded-2xl border-2 border-emerald-300 bg-black" />}
    {img && !cameraOn && <img src={img} alt="" className="w-full max-h-64 object-contain rounded-2xl border bg-white" />}
    <div className="grid grid-cols-2 gap-3">
      {!cameraOn
        ? <Button variant="outline" className="text-xl py-6 rounded-2xl border-2" onClick={openCamera}>{t("senior_check_camera")}</Button>
        : <Button className="bg-emerald-600 text-xl py-6 rounded-2xl font-black" onClick={snap}>{t("senior_check_camera")} 📸</Button>}
      <label className="inline-flex items-center justify-center gap-2 border-2 rounded-2xl px-3 py-2 cursor-pointer hover:bg-slate-50 text-xl font-bold bg-white">
        {t("senior_check_upload")}
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e=>e.target.files?.[0]&&onFile(e.target.files[0])} />
      </label>
    </div>
    {img && !cameraOn && <Button className="w-full bg-teal-600 hover:bg-teal-700 text-2xl py-6 rounded-2xl font-black" disabled={busy} onClick={runCheck}>{busy ? t("senior_check_analyzing") : t("senior_check_go")}</Button>}
    {result?.error && <div className="bg-red-50 border-2 border-red-200 text-red-800 rounded-2xl p-4 text-xl">{t("senior_check_err")}<div className="text-sm mt-1">{result.error}</div></div>}
    {result && !result.error && v && <div className={`rounded-3xl border-4 p-5 space-y-2 ${v.inList ? "bg-emerald-50 border-emerald-400" : "bg-red-50 border-red-400"}`}>
      <div className="text-3xl font-black">{v.inList ? t("senior_check_inlist") : t("senior_check_notinlist")}</div>
      {pr?.recognizedName && <div className="text-xl">{t("senior_check_recognized")} <b>{pr.recognizedName}</b> {pr.strength||""} {typeof pr.confidence==="number" && <span className="text-slate-500">(ثقة {pr.confidence}%)</span>}</div>}
      {v.inList && <>
        <div className="text-2xl font-bold">{v.matchedName} {v.matchedStrength||""}</div>
        {v.takenToday
          ? <div className="text-2xl text-emerald-800 font-black">✅ {t("senior_check_took")}{v.confirmedTime?` · ${t("senior_check_next")} ${v.confirmedTime}`:""}</div>
          : <div className="text-2xl text-amber-800 font-black">⏰ {t("senior_check_nottaken")}{v.nextTime?` · ${t("senior_check_next")} ${v.nextTime}`:""}</div>}
        {pr?.takenDetail && <p className="text-xl text-slate-600">{pr.takenDetail}</p>}
        {!v.takenToday && v.nextTime && <Button className="bg-emerald-600 text-2xl py-5 rounded-2xl font-black w-full" onClick={()=>onTook(v.matchedName)}>{t("senior_check_marktook")}</Button>}
      </>}
      {!v.inList && <p className="text-xl text-red-800 font-bold">{lang==="ar" ? "ما تاخدش الدواء ده قبل ما تسأل ابنك أو الصيدلي." : "Don't take this medicine before asking your son or the pharmacist."}</p>}
      <p className="text-lg text-slate-500">{t("senior_check_warning")}</p>
      <Button variant="outline" className="text-xl py-4 rounded-2xl" onClick={()=>{setResult(null); setImg("");}}>{t("senior_check_retry")}</Button>
    </div>}
    {result && !result.error && !v && pr?.recognizedName && <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 text-xl">{t("senior_check_recognized")} <b>{pr.recognizedName}</b><br/>{t("senior_check_warning")}</div>}
  </CardContent></Card>;
}

function SeniorApp({onLogout}:{onLogout:()=>void}){
  const {t,lang}=useLang();
  const dash=trpc.dashboard.senior.useQuery(undefined,{refetchInterval:15000});
  const utils=trpc.useUtils();
  const confirmM=trpc.confirm.confirm.useMutation({onSuccess:()=>{toast.success("تم تسجيل تناول الدواء ✓"); utils.dashboard.senior.invalidate();},onError:e=>toast.error(errMsg(e))});
  const snoozeM=trpc.confirm.snooze.useMutation({onSuccess:()=>{toast.success("سنذكّرك بعد ١٥ دقيقة"); utils.dashboard.senior.invalidate();}});
  const helpM=trpc.alerts.sendHelp.useMutation({onSuccess:()=>toast.success("تم إرسال طلب المساعدة إلى ابنك ✓"),onError:e=>toast.error(errMsg(e))});
  const [showAssistant,setShowAssistant]=useState(false);
  const [alertOn,setAlertOn]=useState(false);
  const [showCheck,setShowCheck]=useState(false);
  const [rate,setRate]=useState(0.95);
  const now=new Date(); const nextLog=(dash.data?.todayLogs||[]).find((l:any)=>l.status!=="confirmed");
  const handleTookFor=(medName:string)=>{
    const log=(dash.data?.todayLogs||[]).find((l:any)=>l.status!=="confirmed" && l.medName.toLowerCase()===medName.toLowerCase())
      || (dash.data?.todayLogs||[]).find((l:any)=>l.status!=="confirmed");
    if(!log){ toast.error(lang==="ar"?"مفيش جرعة مستنية النهارده":"No pending dose today"); return; }
    setAlertOn(false);
    confirmM.mutate({logId:log.id});
    speak(lang==="ar" ? `تمام يا حاج، سجلت إنك خدت ${log.medName}. برافو عليك.` : `Done — recorded that you took ${log.medName}.`, rate);
  };
  const handleTook=()=>{
    if(!nextLog) return;
    setAlertOn(false);
    confirmM.mutate({logId:nextLog.id});
    speak(lang==="ar" ? `تمام يا حاج، سجلت إنك خدت ${nextLog.medName}. برافو عليك، ربنا يشفيك.` : `Done — I recorded that you took ${nextLog.medName}. Well done.`, rate);
  };
  const {listening,toggle}=useSpeech((txt:string)=>{
    const saidTook = lang==="ar" ? tookPhrasesAr(txt) : /i took it|took it|taken it|i have taken/i.test(txt);
    if(saidTook && nextLog){ handleTook(); }
    else if(/مساعد|مساعدة|عايز ابني|محتاج ابني|help/.test(txt) && /ابني|ابن|son/.test(txt)) helpM.mutate({message: lang==="ar" ? "عايز مساعدة من ابني (طلب صوتي)" : "I need help from my son (voice request)"});
    else if(/مساعد ذكي|افتح المساعد|assistant/.test(txt)) setShowAssistant(true);
    else if(/قادم|التالي|الجاي|next/.test(txt)) speak(nextLog?(lang==="ar"?`الدوا اللي جاي ${nextLog.medName} الساعة ${nextLog.scheduledTime}`:`Next medication is ${nextLog.medName} at ${nextLog.scheduledTime}`):(lang==="ar"?"مفيش دواء تاني النهارده":"No more medications today"), rate);
    else if(/تنبيه|ذكّرني|فكرني|شغّل|شغل/.test(txt)) setAlertOn(true);
    else { setShowAssistant(true); }
  });
  const medById=(id:number)=>dash.data?.meds.find((m:any)=>m.id===id);
  if(dash.isLoading) return <div className="min-h-screen grid place-items-center text-xl">…</div>;
  if(dash.isError) return <div className="min-h-screen grid place-items-center p-6" dir="rtl"><div className="text-center text-red-700 text-xl">تعذّر التحميل: {errMsg(dash.error)}<br/><Button className="mt-4" onClick={()=>dash.refetch()}>حاول مرة أخرى</Button></div></div>;
  const d=dash.data!;
  return <div className="min-h-screen bg-gradient-to-b from-teal-50 to-white" dir={lang==="ar"?"rtl":"ltr"} lang={lang}>
    <header className="max-w-3xl mx-auto flex items-center justify-between p-4">
      <div className="text-2xl font-black text-teal-800">{t("senior_hello")} {d.member.name} 👋</div>
      <div className="flex items-center gap-2"><LangToggle/><Button variant="ghost" onClick={onLogout} className="text-lg">{t("logout")}</Button></div>
    </header>
    <main className="max-w-3xl mx-auto px-4 pb-28 space-y-5">
      {nextLog?<div className="bg-white border-2 border-teal-500 rounded-3xl p-5 shadow-lg">
        <div className="text-lg text-slate-500">{t("senior_next")} · {t("senior_now")}</div>
        <div className="text-4xl font-black mt-1">{nextLog.medName}</div>
        <div className="text-2xl text-teal-700 font-bold mt-1">⏰ الساعة {nextLog.scheduledTime}</div>
        {(()=>{const m=medById(nextLog.medicationId); return m?<div className="text-xl text-slate-600 mt-2">{m.strength||""} {m.dose||""}<br/>{m.instructions||""}{m.imageUrl&&<img src={m.imageUrl} alt={m.name} className="mt-2 rounded-xl max-h-40"/>}</div>:null;})()}
        <div className="grid grid-cols-1 gap-3 mt-5">
          <Button className="bg-emerald-600 hover:bg-emerald-700 text-3xl py-8 rounded-2xl font-black" disabled={confirmM.isPending} onClick={handleTook}>{t("senior_took")}</Button>
          <div className="flex gap-3"><Button variant="outline" className="flex-1 text-xl py-6 rounded-2xl" onClick={()=>snoozeM.mutate({logId:nextLog.id,minutes:15})}>⏰ {t("senior_snooze")}</Button>
          <Button variant="outline" className="flex-1 text-xl py-6 rounded-2xl" onClick={()=>speak(lang==="ar"?`دواك اللي جاي ${nextLog.medName} الساعة ${nextLog.scheduledTime}`:`Next medication ${nextLog.medName} at ${nextLog.scheduledTime}`, rate)}><Volume2 className="ml-2"/>{t("senior_listen")}</Button></div>
        </div>
      </div>:<div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-6 text-center"><div className="text-3xl font-black text-emerald-800">{t("senior_done")}</div><p className="text-xl text-emerald-700 mt-1">{t("senior_done_sub")}</p></div>}

      {nextLog && <>
        <VoiceAlertLoop active={alertOn} medName={nextLog.medName} scheduledTime={nextLog.scheduledTime} rate={rate} lang={lang}
          onTook={handleTook} onStop={()=>setAlertOn(false)} />
        {!alertOn && <Button className="w-full bg-red-600 hover:bg-red-700 text-2xl py-6 rounded-2xl font-black shadow-lg" onClick={()=>{primeVoices(); unlockAudio(); setAlertOn(true);}}>{t("senior_alert_start")}</Button>}
        {!alertOn && <p className="text-center text-lg text-slate-500 -mt-3">{t("senior_alert_hint")}</p>}
      </>}

      <div className="grid grid-cols-2 gap-3">
        <Button className="bg-red-600 hover:bg-red-700 text-2xl py-7 rounded-2xl font-black" onClick={()=>helpM.mutate({message: lang==="ar"?"عايز مساعدة من ابني":"I need help from my son"})}><HelpCircle className="ml-2"/>{t("senior_help")}</Button>
        <Button className="bg-teal-600 hover:bg-teal-700 text-2xl py-7 rounded-2xl font-black" onClick={()=>setShowAssistant(!showAssistant)}><MessageCircle className="ml-2"/>{t("senior_assistant")}</Button>
        <Button className="bg-emerald-600 hover:bg-emerald-700 text-2xl py-7 rounded-2xl font-black" onClick={()=>setShowCheck(!showCheck)}>{t("senior_check_btn")}</Button>
        <Button variant={listening?"destructive":"outline"} className="text-2xl py-7 rounded-2xl font-black border-2" onClick={toggle}>{listening?<MicOff className="ml-2"/>:<Mic className="ml-2"/>}{listening?"…":"🎤"}</Button>
        <div className="bg-white border-2 rounded-2xl p-3"><label className="text-lg font-bold block">{t("senior_voice_rate")}</label><input type="range" min="0.6" max="1.3" step="0.05" value={rate} onChange={e=>setRate(Number(e.target.value))} className="w-full"/></div>
      </div>

      {showCheck && <SeniorMedicineCheck rate={rate} onTook={handleTookFor} />}

      {showAssistant && <SeniorAssistant speakRate={rate} onClose={()=>setShowAssistant(false)}/>}

      <section><h2 className="text-3xl font-black mb-3">{t("senior_today")}</h2>
        <div className="space-y-3">{d.todayLogs.length===0?<p className="text-xl text-slate-500 bg-white rounded-2xl p-4">{t("senior_no_today")}</p>:d.todayLogs.map((l:any)=>{const m=medById(l.medicationId); return <div key={l.id} className="bg-white rounded-3xl border-2 p-4 flex items-center justify-between gap-3">
          <div><div className="text-2xl font-black">{l.medName}</div><div className="text-xl text-slate-500">⏰ {l.scheduledTime} {m?.dose?`· ${m.dose}`:""}</div><div className="text-lg">{statusBadge(l.status)}</div></div>
          {m?.imageUrl&&<img src={m.imageUrl} alt="" className="w-20 h-20 object-cover rounded-2xl"/>}
          {l.status!=="confirmed"&&<Button className="bg-emerald-600 text-xl px-5 py-4 rounded-2xl shrink-0" onClick={()=>confirmM.mutate({logId:l.id})}>✓ أخذته</Button>}
        </div>;})}</div>
      </section>

      <section><h2 className="text-3xl font-black mb-3">{t("senior_mymeds")}</h2>
        <div className="space-y-2">{d.meds.length===0?<p className="text-xl text-slate-500">{t("senior_no_meds")}</p>:d.meds.map((m:any)=><div key={m.id} className="bg-white rounded-2xl border p-4 text-xl"><b>{m.name}</b> {m.strength||""} — {m.dose||""}<br/><span className="text-slate-500">{t("senior_times")}: {m.timesJson} {m.instructions?`· ${m.instructions}`:""}</span></div>)}</div>
      </section>
      <p className="text-center text-slate-400">MEDIMATE AI · صحّتك متصلة بعائلتك</p>
    </main>
  </div>;
}

function SeniorAssistant({onClose,speakRate}:{onClose:()=>void;speakRate:number}){
  const [q,setQ]=useState(""); const [msgs,setMsgs]=useState<{role:string;content:string}[]>([]);
  const hist=trpc.assistant.history.useQuery(undefined,{retry:false});
  useEffect(()=>{ if(hist.data) setMsgs(hist.data.map((m:any)=>({role:m.role,content:m.content}))); },[hist.data?.length]);
  const ask=trpc.assistant.ask.useMutation({onSuccess:d=>{setMsgs(m=>[...m,{role:"assistant",content:d.answer}]); speak(d.answer,speakRate);},onError:e=>setMsgs(m=>[...m,{role:"assistant",content:"حدث خطأ: "+errMsg(e)}])});
  const send=(t:string)=>{ if(!t.trim())return; setMsgs(m=>[...m,{role:"user",content:t}]); setQ(""); ask.mutate({question:t}); };
  const {listening,toggle}=useSpeech(t=>send(t));
  return <Card className="border-2 border-teal-400 shadow-lg"><CardContent className="p-4 space-y-3">
    <div className="flex justify-between items-center"><h3 className="text-2xl font-black">المساعد الذكي</h3><Button variant="ghost" onClick={onClose}>إغلاق ✕</Button></div>
    <div className="flex flex-wrap gap-2">{["ما الدواء الذي يجب أن آخذه الآن؟","ما الدواء القادم؟","هل سجلت أنني تناولت دوائي اليوم؟","متى موعد الدواء التالي؟","كيف أرسل طلب مساعدة لابني؟"].map(s=><button key={s} onClick={()=>send(s)} className="bg-teal-50 border border-teal-200 rounded-full px-3 py-2 text-lg">{s}</button>)}</div>
    <div className="space-y-2 max-h-72 overflow-y-auto">{msgs.map((m,i)=><div key={i} className={`rounded-2xl px-4 py-3 text-xl whitespace-pre-wrap ${m.role==="user"?"bg-teal-600 text-white":"bg-slate-100"}`}>{m.content}{m.role==="assistant"&&<button className="mr-2" onClick={()=>speak(m.content,speakRate)}><Volume2/></button>}</div>)}
    {ask.isPending&&<p className="text-lg text-slate-400">جارٍ التفكير…</p>}</div>
    <div className="flex gap-2"><Button variant={listening?"destructive":"outline"} className="text-xl px-4" onClick={toggle}>{listening?<MicOff/>:<Mic/>}</Button>
    <Input className="text-xl py-6" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send(q)} placeholder="اكتب أو تحدث…"/>
    <Button className="bg-teal-600 text-xl px-5" onClick={()=>send(q)}><Send/></Button></div>
  </CardContent></Card>;
}
