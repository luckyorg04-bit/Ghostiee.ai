import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Mode = 'Auto' | 'Normal' | 'Image' | 'Video' | 'Voice' | 'Deep Research';
type Tab = 'Home' | 'Chat' | 'Create' | 'Library' | 'Profile';
type Message = {id: string; role: 'user' | 'assistant' | 'system'; text: string; mode?: Mode; createdAt: number};
type SavedPrompt = {id: string; title: string; prompt: string; mode: Mode};
const MODES: Mode[] = ['Auto', 'Normal', 'Image', 'Video', 'Voice', 'Deep Research'];
const STORAGE_MESSAGES = 'ghostiee.messages.v2';
const STORAGE_PROMPTS = 'ghostiee.prompts.v1';
const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/$/, '');

const makeId = () => Date.now().toString() + Math.random().toString(36).slice(2, 7);
const safeArray = <T,>(raw: string | null): T[] => {
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
};

function Pill({label, selected, onPress}: {label: string; selected?: boolean; onPress: () => void}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.pill, selected && styles.pillSelected]}><Text style={[styles.pillText, selected && styles.pillTextSelected]}>{label}</Text></Pressable>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Home');
  const [mode, setMode] = useState<Mode>('Auto');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([]);
  const [busy, setBusy] = useState(false);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [messageRaw, promptRaw] = await Promise.all([
          AsyncStorage.getItem(STORAGE_MESSAGES), AsyncStorage.getItem(STORAGE_PROMPTS),
        ]);
        if (!alive) return;
        setMessages(safeArray<Message>(messageRaw));
        setSavedPrompts(safeArray<SavedPrompt>(promptRaw));
      } catch {
        if (alive) Alert.alert('Storage unavailable', 'Local history could not be loaded. You can still use the app.');
      } finally { if (alive) setStorageReady(true); }
    })();
    return () => { alive = false; };
  }, []);

  const persistMessages = useCallback(async (next: Message[]) => {
    setMessages(next);
    try { await AsyncStorage.setItem(STORAGE_MESSAGES, JSON.stringify(next)); }
    catch { Alert.alert('Save failed', 'This conversation could not be saved on this device.'); }
  }, []);

  const persistPrompts = useCallback(async (next: SavedPrompt[]) => {
    setSavedPrompts(next);
    try { await AsyncStorage.setItem(STORAGE_PROMPTS, JSON.stringify(next)); }
    catch { Alert.alert('Save failed', 'Your prompt could not be saved.'); }
  }, []);

  const sendMessage = useCallback(async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;
    const userMessage: Message = {id: makeId(), role: 'user', text, mode, createdAt: Date.now()};
    const next = [...messages, userMessage];
    await persistMessages(next);
    setInput('');
    setTab('Chat');
    if (!API_BASE_URL) {
      await persistMessages([...next, {
        id: makeId(), role: 'system',
        text: 'Chat is saved on this device. Live AI is not connected yet. Configure EXPO_PUBLIC_API_BASE_URL on the build to connect your Ghostiee API.',
        mode, createdAt: Date.now(),
      }]);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(API_BASE_URL + '/v1/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: text, mode}),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'The AI service could not complete this request.');
      const answer = typeof payload.result === 'string' ? payload.result : payload.result?.text;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('The API returned an empty response.');
      await persistMessages([...next, {id: makeId(), role: 'assistant', text: answer, mode, createdAt: Date.now()}]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Connection failed. Please try again.';
      await persistMessages([...next, {id: makeId(), role: 'system', text: message, mode, createdAt: Date.now()}]);
    } finally { setBusy(false); }
  }, [input, busy, mode, messages, persistMessages]);

  const newChat = useCallback(() => {
    if (!messages.length) return;
    Alert.alert('Start a new chat?', 'Your current conversation will be cleared from this device.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Clear chat', style: 'destructive', onPress: () => { void persistMessages([]); setTab('Chat'); }},
    ]);
  }, [messages.length, persistMessages]);

  const savePrompt = useCallback((title: string, prompt: string, selectedMode: Mode) => {
    const exists = savedPrompts.some(p => p.prompt === prompt);
    if (exists) { Alert.alert('Already saved', 'This prompt is already in your library.'); return; }
    void persistPrompts([{id: makeId(), title, prompt, mode: selectedMode}, ...savedPrompts]);
    Alert.alert('Saved', 'Prompt added to your Library.');
  }, [savedPrompts, persistPrompts]);

  const headerSubtitle = useMemo(() => {
    if (tab === 'Chat') return 'YOUR CONVERSATION';
    if (tab === 'Create') return 'CREATIVE STUDIO';
    if (tab === 'Library') return 'SAVED PROMPTS';
    if (tab === 'Profile') return 'APP SETTINGS';
    return 'YOUR AI WORKSPACE';
  }, [tab]);

  const renderChat = () => (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.chatTop}>
        <View><Text style={styles.eyebrow}>GHOSTIEE AI</Text><Text style={styles.heading}>What can I help you with?</Text></View>
        <Pressable accessibilityRole="button" onPress={newChat} style={styles.newChat}><Text style={styles.newChatText}>＋ New</Text></Pressable>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.chatContent} keyboardShouldPersistTaps="handled">
        {messages.length === 0 ? <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>✦</Text><Text style={styles.cardTitle}>Start with an idea</Text>
          <Text style={styles.muted}>Ask a question, write something, or choose a creative mode below.</Text>
          <View style={styles.suggestionWrap}>{['Write a professional email','Explain a complex topic','Create a marketing plan'].map(item =>
            <Pressable key={item} onPress={() => {setInput(item);}} style={styles.suggestion}><Text style={styles.suggestionText}>{item}  ↗</Text></Pressable>
          )}</View>
        </View> : messages.map(item => <View key={item.id} style={[styles.messageCard, item.role === 'user' ? styles.userCard : item.role === 'system' ? styles.systemCard : styles.aiCard]}>
          <Text style={styles.messageRole}>{item.role === 'user' ? 'YOU' : item.role === 'system' ? 'NOTICE' : 'GHOSTIEE'}</Text>
          <Text selectable style={styles.messageText}>{item.text}</Text>
        </View>)}
        {busy ? <View style={styles.loadingRow}><ActivityIndicator color="#b49aff"/><Text style={styles.muted}>Working on your request…</Text></View> : null}
      </ScrollView>
      <View style={styles.composer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.modeStrip}>{MODES.map(item =>
          <Pill key={item} label={item} selected={mode === item} onPress={() => setMode(item)}/>
        )}</ScrollView>
        <View style={styles.inputBox}>
          <TextInput value={input} onChangeText={setInput} placeholder="Message Ghostiee…" placeholderTextColor="#77778d"
            multiline maxLength={12000} style={styles.input} returnKeyType="default"/>
          <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!input.trim() || busy}
            onPress={() => void sendMessage()} style={[styles.sendButton, (!input.trim() || busy) && styles.sendDisabled]}>
            {busy ? <ActivityIndicator color="#fff" size="small"/> : <Text style={styles.sendGlyph}>↑</Text>}
          </Pressable>
        </View>
        <Text style={styles.disclaimer}>{API_BASE_URL ? 'Your request is sent securely to your configured Ghostiee API.' : 'Local preview · Live AI connection not configured'}</Text>
      </View>
    </KeyboardAvoidingView>
  );

  const renderHome = () => <ScrollView contentContainerStyle={styles.page}>
    <View style={styles.hero}><Text style={styles.eyebrow}>ONE WORKSPACE. MANY POSSIBILITIES.</Text><Text style={styles.heroTitle}>Meet your new{ '\n' }AI workspace.</Text><Text style={styles.heroText}>Think, create, research and get things done with Ghostiee.</Text>
      <Pressable onPress={() => setTab('Chat')} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Start chatting  →</Text></Pressable>
    </View>
    <Text style={styles.sectionTitle}>Choose a task</Text>
    <View style={styles.featureGrid}>{([
      ['✦','Normal','Everyday questions and writing'],
      ['◎','Image','Create visual concepts'],
      ['▶','Video','Plan video concepts'],
      ['◖','Voice','Voice-first workflows'],
      ['⌕','Deep Research','Explore a topic in depth'],
      ['✧','Auto','Let Ghostiee choose the mode'],
    ] as [string, Mode, string][]).map(([icon,label,desc]) =>
      <Pressable key={label} onPress={() => {setMode(label);setTab('Chat');}} style={styles.featureCard}>
        <Text style={styles.featureIcon}>{icon}</Text><Text style={styles.featureTitle}>{label}</Text><Text style={styles.featureDesc}>{desc}</Text>
      </Pressable>
    )}</View>
    <View style={styles.statusCard}><View style={styles.statusDot}/><View style={styles.flex}><Text style={styles.cardTitle}>Workspace status</Text><Text style={styles.muted}>{API_BASE_URL ? 'API endpoint configured' : 'Offline preview — API endpoint required for live AI responses'}</Text></View></View>
  </ScrollView>;

  const renderCreate = () => <ScrollView contentContainerStyle={styles.page}>
    <Text style={styles.eyebrow}>MAKE SOMETHING NEW</Text><Text style={styles.heading}>Create Studio</Text><Text style={styles.muted}>Choose a workflow to start. Live generation requires the matching service to be connected.</Text>
    {([
      ['▧','Image concepts','Turn a brief into a detailed image prompt.','Image','Describe a visual concept for a premium campaign.'],
      ['▶','Video concepts','Develop a storyboard and shot list.','Video','Create a 30-second video concept with a scene-by-scene storyboard.'],
      ['◖','Voice scripts','Prepare narration, scripts and voice content.','Voice','Write a clear, engaging voiceover script for my topic.'],
      ['⌕','Research brief','Structure a deep research request.','Deep Research','Research this topic and prepare a structured brief with key findings.'],
    ] as [string,string,string,Mode,string][]).map(([icon,title,desc,m,prompt]) =>
      <Pressable key={title} onPress={() => {setMode(m);setInput(prompt);setTab('Chat');}} style={styles.toolCard}>
        <Text style={styles.toolIcon}>{icon}</Text><View style={styles.flex}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.muted}>{desc}</Text></View><Text style={styles.arrow}>↗</Text>
        <Pressable onPress={() => savePrompt(title,prompt,m)} style={styles.saveAction}><Text style={styles.saveActionText}>Save prompt</Text></Pressable>
      </Pressable>
    )}
  </ScrollView>;

  const renderLibrary = () => <ScrollView contentContainerStyle={styles.page}>
    <Text style={styles.eyebrow}>YOUR PERSONAL COLLECTION</Text><Text style={styles.heading}>Library</Text><Text style={styles.muted}>Saved prompts stay on this device.</Text>
    {savedPrompts.length === 0 ? <View style={styles.emptyCard}><Text style={styles.cardTitle}>Nothing saved yet</Text><Text style={styles.muted}>Save a prompt from Create Studio to find it here.</Text></View> :
      savedPrompts.map(item => <View key={item.id} style={styles.libraryCard}><View style={styles.rowBetween}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.tag}>{item.mode}</Text></View><Text style={styles.muted}>{item.prompt}</Text><View style={styles.rowBetween}>
        <Pressable onPress={() => {setMode(item.mode);setInput(item.prompt);setTab('Chat');}}><Text style={styles.linkText}>Use prompt →</Text></Pressable>
        <Pressable onPress={() => void persistPrompts(savedPrompts.filter(p => p.id !== item.id))}><Text style={styles.deleteText}>Remove</Text></Pressable>
      </View></View>)
    }
  </ScrollView>;

  const renderProfile = () => <ScrollView contentContainerStyle={styles.page}>
    <Text style={styles.eyebrow}>GHOSTIEE ACCOUNT</Text><Text style={styles.heading}>Settings</Text>
    <View style={styles.profileCard}><View style={styles.avatar}><Text style={styles.avatarText}>G</Text></View><View style={styles.flex}><Text style={styles.cardTitle}>Ghostiee workspace</Text><Text style={styles.muted}>Android app · Version 1.2.0</Text></View></View>
    <View style={styles.settingsCard}><Text style={styles.cardTitle}>Connection</Text><Text style={styles.muted}>{API_BASE_URL ? API_BASE_URL : 'No API endpoint configured in this build.'}</Text><Text style={styles.helper}>For security, AI provider credentials belong on the server, never inside this app.</Text></View>
    <View style={styles.settingsCard}><Text style={styles.cardTitle}>On-device data</Text><Text style={styles.muted}>{messages.length} chat messages · {savedPrompts.length} saved prompts</Text><Pressable onPress={() => Alert.alert('Clear local data?', 'This removes chat history and saved prompts from this device.', [{text:'Cancel',style:'cancel'},{text:'Clear',style:'destructive',onPress: async () => {await persistMessages([]);await persistPrompts([]);}}])}><Text style={styles.deleteText}>Clear local data</Text></Pressable></View>
    <Text style={styles.footerNote}>Ghostiee does not expose AI provider names in the user interface. Live features activate when the secure backend is configured.</Text>
  </ScrollView>;

  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle="light-content" backgroundColor="#090914"/>
    <View style={styles.header}><Pressable onPress={() => setTab('Home')}><Text style={styles.brand}>ghostiee<Text style={styles.brandAccent}>.ai</Text></Text></Pressable><Text style={styles.headerSubtitle}>{headerSubtitle}</Text>
      <Pressable onPress={() => setTab('Profile')} style={styles.headerAvatar}><Text style={styles.headerAvatarText}>G</Text></Pressable>
    </View>
    <View style={styles.main}>{tab === 'Home' ? renderHome() : tab === 'Chat' ? renderChat() : tab === 'Create' ? renderCreate() : tab === 'Library' ? renderLibrary() : renderProfile()}</View>
    <View style={styles.bottomNav}>{(['Home','Chat','Create','Library','Profile'] as Tab[]).map((item,index) =>
      <Pressable key={item} onPress={() => setTab(item)} style={styles.navItem}>
        <Text style={[styles.navIcon, tab === item && styles.navActive]}>{['⌂','◌','✧','▤','○'][index]}</Text>
        <Text style={[styles.navLabel, tab === item && styles.navActive]}>{item}</Text>
      </Pressable>
    )}</View>
    {!storageReady ? <View style={styles.storageNotice}><ActivityIndicator size="small" color="#b49aff"/><Text style={styles.storageText}>Loading workspace…</Text></View> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  flex:{flex:1}, safe:{flex:1,backgroundColor:'#090914'}, main:{flex:1},
  header:{minHeight:66,paddingHorizontal:20,paddingVertical:10,flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderBottomColor:'#1d1d2d'},
  brand:{color:'#fff',fontSize:24,fontWeight:'900',letterSpacing:-1.2},brandAccent:{color:'#ad91ff'},
  headerSubtitle:{flex:1,color:'#77778d',fontSize:9,fontWeight:'800',letterSpacing:1.5,marginLeft:13},
  headerAvatar:{width:34,height:34,borderRadius:17,backgroundColor:'#2c2448',alignItems:'center',justifyContent:'center'},
  headerAvatarText:{color:'#d5c7ff',fontWeight:'900'},
  page:{padding:20,paddingBottom:32},eyebrow:{color:'#ae91ff',fontSize:10,fontWeight:'900',letterSpacing:1.8},
  heading:{color:'#fff',fontSize:29,fontWeight:'900',letterSpacing:-1,marginTop:7},hero:{padding:22,backgroundColor:'#171426',borderWidth:1,borderColor:'#342950',borderRadius:23,marginBottom:25},
  heroTitle:{color:'#fff',fontSize:34,fontWeight:'900',letterSpacing:-1.5,marginTop:13},heroText:{color:'#a5a2b8',fontSize:14,lineHeight:21,marginTop:9},
  primaryButton:{alignSelf:'flex-start',backgroundColor:'#8b5cf6',paddingHorizontal:18,paddingVertical:13,borderRadius:13,marginTop:20},
  primaryButtonText:{color:'#fff',fontWeight:'800',fontSize:13},sectionTitle:{color:'#fff',fontSize:17,fontWeight:'800',marginBottom:13},
  featureGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},featureCard:{width:'48.2%',minHeight:130,backgroundColor:'#141421',borderWidth:1,borderColor:'#29293c',borderRadius:17,padding:14,marginBottom:11},
  featureIcon:{color:'#b49aff',fontSize:23},featureTitle:{color:'#fff',fontSize:14,fontWeight:'800',marginTop:10},featureDesc:{color:'#88889d',fontSize:11,lineHeight:16,marginTop:5},
  statusCard:{flexDirection:'row',alignItems:'center',backgroundColor:'#141421',borderWidth:1,borderColor:'#29293c',borderRadius:16,padding:15,marginTop:12},
  statusDot:{width:9,height:9,borderRadius:5,backgroundColor:'#e0a34c',marginRight:12},cardTitle:{color:'#f7f5ff',fontSize:15,fontWeight:'800'},
  muted:{color:'#8e8da3',fontSize:12,lineHeight:18,marginTop:5},chatTop:{paddingHorizontal:19,paddingTop:18,paddingBottom:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  chatTop: {paddingHorizontal:19,paddingTop:18,paddingBottom:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  heading: {color:'#fff',fontSize:26,fontWeight:'900',letterSpacing:-.8,marginTop:6},
  newChat:{borderWidth:1,borderColor:'#45405d',paddingHorizontal:12,paddingVertical:9,borderRadius:11},newChatText:{color:'#d6caff',fontSize:12,fontWeight:'800'},
  chatContent:{paddingHorizontal:16,paddingBottom:18,flexGrow:1},emptyCard:{padding:20,borderWidth:1,borderColor:'#2a293d',backgroundColor:'#141421',borderRadius:19,marginTop:22},
  emptyIcon:{color:'#b49aff',fontSize:27},suggestionWrap:{marginTop:14},suggestion:{paddingVertical:10,borderTopWidth:1,borderTopColor:'#29293b'},
  suggestionText:{color:'#d3c7ff',fontSize:12,fontWeight:'700'},messageCard:{padding:14,borderRadius:16,marginTop:10,maxWidth:'94%'},
  userCard:{alignSelf:'flex-end',backgroundColor:'#30264f'},aiCard:{alignSelf:'flex-start',backgroundColor:'#171725',borderWidth:1,borderColor:'#2a2a3d'},
  systemCard:{alignSelf:'stretch',backgroundColor:'#2a2118',borderWidth:1,borderColor:'#614729'},messageRole:{color:'#bca5ff',fontSize:9,fontWeight:'900',letterSpacing:1.2,marginBottom:6},
  messageText:{color:'#f3f0ff',fontSize:14,lineHeight:21},loadingRow:{flexDirection:'row',alignItems:'center',gap:9,padding:12},
  composer:{paddingHorizontal:14,paddingTop:9,paddingBottom:8,borderTopWidth:1,borderTopColor:'#222236',backgroundColor:'#0d0d18'},
  modeStrip:{maxHeight:39,marginBottom:8},pill:{paddingHorizontal:12,paddingVertical:8,borderRadius:18,borderWidth:1,borderColor:'#35354b',marginRight:7},
  pillSelected:{backgroundColor:'#332750',borderColor:'#9c7bfa'},pillText:{color:'#9998ad',fontSize:11,fontWeight:'700'},pillTextSelected:{color:'#fff'},
  inputBox:{flexDirection:'row',alignItems:'flex-end',backgroundColor:'#181826',borderWidth:1,borderColor:'#38384e',borderRadius:16,paddingLeft:13,paddingRight:7},
  input:{flex:1,color:'#fff',fontSize:14,minHeight:47,maxHeight:115,paddingTop:13,paddingBottom:10},sendButton:{width:36,height:36,borderRadius:12,backgroundColor:'#8b5cf6',alignItems:'center',justifyContent:'center',marginBottom:6},
  sendDisabled:{opacity:.45},sendGlyph:{color:'#fff',fontSize:23,fontWeight:'900',marginTop:-2},disclaimer:{color:'#69697d',fontSize:9,marginTop:7,marginLeft:3},
  toolCard:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',backgroundColor:'#151522',borderWidth:1,borderColor:'#2a2a3c',borderRadius:17,padding:15,marginTop:12},
  toolIcon:{fontSize:24,color:'#b49aff',marginRight:13},arrow:{color:'#b49aff',fontSize:19,marginLeft:8},saveAction:{width:'100%',borderTopWidth:1,borderTopColor:'#2b2b3d',paddingTop:11,marginTop:12},
  saveActionText:{color:'#c7b7ff',fontSize:11,fontWeight:'800'},libraryCard:{padding:16,backgroundColor:'#151522',borderWidth:1,borderColor:'#2b2b3d',borderRadius:16,marginTop:12},
  rowBetween:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8},tag:{color:'#c7b7ff',fontSize:10,backgroundColor:'#30264f',paddingHorizontal:8,paddingVertical:5,borderRadius:9},
  linkText:{color:'#c7b7ff',fontSize:12,fontWeight:'800'},deleteText:{color:'#e58a8a',fontSize:12,fontWeight:'800',marginTop:13},
  profileCard:{flexDirection:'row',alignItems:'center',backgroundColor:'#151522',borderWidth:1,borderColor:'#2b2b3d',borderRadius:17,padding:16,marginTop:20},
  avatar:{width:45,height:45,borderRadius:15,backgroundColor:'#342750',alignItems:'center',justifyContent:'center',marginRight:13},avatarText:{color:'#fff',fontSize:21,fontWeight:'900'},
  settingsCard:{padding:16,backgroundColor:'#151522',borderWidth:1,borderColor:'#2b2b3d',borderRadius:16,marginTop:13},
  helper:{color:'#aaa0c8',fontSize:11,lineHeight:17,marginTop:12},footerNote:{color:'#67677c',fontSize:10,lineHeight:16,marginTop:20},
  bottomNav:{height:64,flexDirection:'row',justifyContent:'space-around',alignItems:'center',backgroundColor:'#10101b',borderTopWidth:1,borderTopColor:'#242437',paddingBottom:4},
  navItem:{flex:1,alignItems:'center',justifyContent:'center'},navIcon:{color:'#6f6f84',fontSize:18},navLabel:{color:'#77778c',fontSize:9,marginTop:3,fontWeight:'700'},
  navActive:{color:'#c7b5ff'},storageNotice:{position:'absolute',top:70,alignSelf:'center',backgroundColor:'#252039',borderRadius:20,paddingHorizontal:13,paddingVertical:8,flexDirection:'row',alignItems:'center',gap:8},
  storageText:{color:'#d7caff',fontSize:10},
});
