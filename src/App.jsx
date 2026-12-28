import { Suspense, lazy, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { nextConfirmed } from './lib/stats.js'
import { BottomNav, SideNav, UIProvider, useUI } from './components/ui.jsx'
import { getState, saveWorkout, useStore } from './services/store.js'
import { getProfile } from './services/profile.js'
import { todayISO } from './lib/dates.js'
import Home from './pages/Home.jsx'
import Races from './pages/Races.jsx'
import History from './pages/History.jsx'
import Goals from './pages/Goals.jsx'
import ImportPrompt from './components/ImportPrompt.jsx'

// Telas menos usadas (e as que trazem bibliotecas grandes) carregam só quando abertas.
const RaceForm = lazy(() => import('./pages/RaceForm.jsx'))
const RaceDetail = lazy(() => import('./pages/RaceDetail.jsx'))
const ResultForm = lazy(() => import('./pages/ResultForm.jsx'))
const Settings = lazy(() => import('./pages/Settings.jsx'))
const GoalForm = lazy(() => import('./pages/GoalForm.jsx'))
const GoalDetail = lazy(() => import('./pages/GoalDetail.jsx'))
const Account = lazy(() => import('./pages/Account.jsx'))
const ShareResult = lazy(() => import('./pages/ShareResult.jsx'))
const Compare = lazy(() => import('./pages/Compare.jsx'))
const CompareMany = lazy(() => import('./pages/CompareMany.jsx'))
const Reminders = lazy(() => import('./pages/Reminders.jsx'))
const RaceDay = lazy(() => import('./pages/RaceDay.jsx'))
const Decide = lazy(() => import('./pages/Decide.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const Logistics = lazy(() => import('./pages/Logistics.jsx'))
const YearReview = lazy(() => import('./pages/YearReview.jsx'))
const Privacy = lazy(() => import('./pages/Privacy.jsx'))
const Credits = lazy(() => import('./pages/Credits.jsx'))
const PeoplePlaces = lazy(() => import('./pages/PeoplePlaces.jsx'))
const Painel = lazy(() => import('./pages/Painel.jsx'))
const Workouts = lazy(() => import('./pages/Workouts.jsx'))
const WorkoutForm = lazy(() => import('./pages/WorkoutForm.jsx'))
const WorkoutDetail = lazy(() => import('./pages/WorkoutDetail.jsx'))
const WorkoutImport = lazy(() => import('./pages/WorkoutImport.jsx'))
const Stories = lazy(() => import('./pages/Stories.jsx'))
const Passport = lazy(() => import('./pages/Passport.jsx'))
const RunsMap = lazy(() => import('./pages/RunsMap.jsx'))
const NearRaces = lazy(() => import('./pages/NearRaces.jsx'))
const Cycle = lazy(() => import('./pages/Cycle.jsx'))
const Ficha = lazy(() => import('./pages/Ficha.jsx'))
const FichaEdit = lazy(() => import('./pages/FichaEdit.jsx'))
const GymSession = lazy(() => import('./pages/GymSession.jsx'))
const WeekPlanner = lazy(() => import('./pages/WeekPlanner.jsx'))
const Challenges = lazy(() => import('./pages/Challenges.jsx'))
const ChallengeDetail = lazy(() => import('./pages/Challenges.jsx').then((m) => ({ default: m.ChallengeDetail })))
const SetupStatus = lazy(() => import('./pages/SetupStatus.jsx'))
const CoachReport = lazy(() => import('./pages/CoachReport.jsx'))
const SharedReport = lazy(() => import('./pages/CoachReport.jsx').then((m) => ({ default: m.SharedReport })))
const JoinChallenge = lazy(() => import('./pages/Challenges.jsx').then((m) => ({ default: m.JoinChallenge })))
import UpdatePrompt from './components/UpdatePrompt.jsx'

/** Busca sozinha as atividades novas do Garmin ao abrir e ao voltar para o app (só se conectado). */
function GarminAuto({ ready }) {
  const { notify } = useUI()
  useEffect(() => {
    if (!ready) return undefined
    const run = () => {
      let on = false
      try { on = !!localStorage.getItem('minhas-corridas:garmin') } catch { /* sem armazenamento */ }
      if (!on || document.visibilityState === 'hidden') return
      import('./services/garmin.js')
        .then((m) => m.syncGarmin())
        .then((r) => {
          if (!r) return
          if (r.imported) notify(r.imported === 1 ? '⌚ 1 atividade nova do Garmin' : `⌚ ${r.imported} atividades novas do Garmin`)
          else if (r.pending) notify('⌚ Atividade do Garmin esperando você escolher o treino (Treinos)')
        })
        .catch(() => { /* sem rede ou chave recusada: a tela Treinos mostra o motivo ao buscar */ })
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [ready])
  return null
}

/** Regra para treinos que passaram sem marcar (Treinos → “Treino que passar sem marcar”). Roda ao abrir e ao voltar. */
function MissedRuleAuto({ ready }) {
  const { notify } = useUI()
  useEffect(() => {
    if (!ready) return undefined
    const run = () => {
      if (document.visibilityState === 'hidden') return
      const rule = getProfile()?.data?.missedRule ?? 'perguntar'
      if (rule === 'perguntar') return
      const today = todayISO()
      if (!getState().workouts.some((w) => w.status === 'planejado' && w.date && w.date < today)) return
      import('./lib/reschedule.js').then(({ applyMissedRule, dayLabel, moveWorkout }) => {
        const { workouts, races, goals } = getState()
        const todo = applyMissedRule(rule, { workouts, races, goals, today })
        for (const x of todo) saveWorkout(x.skip ? { ...x.w, status: 'pulado' } : moveWorkout(x.w, x.to, today, true))
        if (todo.length === 1) notify(todo[0].skip ? `“${todo[0].w.name}” marcado como não feito` : `“${todo[0].w.name}” remanejado para ${dayLabel(todo[0].to)}`)
        else if (todo.length > 1) notify(rule === 'pular' ? `${todo.length} treinos marcados como não feitos` : `${todo.length} treinos remanejados`)
      }).catch(() => {})
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [ready])
  return null
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  const store = useStore()
  const { pathname } = useLocation()
  // Relatório compartilhado (/r/token): página só de leitura, sem o menu do app
  if (pathname.startsWith('/r/')) {
    return (
      <UIProvider>
        <Suspense fallback={<div className="loading"><div><div className="spinner" />Abrindo…</div></div>}>
          <Routes><Route path="/r/:token" element={<SharedReport />} /></Routes>
        </Suspense>
      </UIProvider>
    )
  }
  return (
    <UIProvider>
      <div className="app">
        <ScrollTop />
        <GarminAuto ready={store.status === 'ready'} />
        <MissedRuleAuto ready={store.status === 'ready'} />
        {store.status === 'loading' && (
          <div className="loading"><div><div className="spinner" />Carregando suas corridas…</div></div>
        )}
        {store.status === 'error' && (
          <div className="page" style={{ paddingTop: 40 }}>
            <div className="alert alert-error" role="alert"><div><b>Não foi possível abrir seus dados.</b><br />{store.error}</div></div>
            <Link to="/ajustes" className="btn btn-dark btn-block" style={{ marginTop: 14 }}>Ir para Ajustes e restaurar backup</Link>
          </div>
        )}
        {(store.status === 'ready' || store.status === 'error') && (
          <Suspense fallback={<div className="loading"><div><div className="spinner" />Abrindo…</div></div>}>
          <Routes>
            {store.status === 'ready' && (
              <>
                <Route path="/" element={<Home />} />
                <Route path="/corridas" element={<Races />} />
                <Route path="/corridas/nova" element={<RaceForm />} />
                <Route path="/corridas/:id" element={<RaceDetail />} />
                <Route path="/corridas/:id/editar" element={<RaceForm />} />
                <Route path="/corridas/:id/resultado" element={<ResultForm />} />
                <Route path="/corridas/:id/compartilhar" element={<ShareResult />} />
                <Route path="/corridas/:id/dia" element={<RaceDay />} />
                <Route path="/corridas/:id/logistica" element={<Logistics />} />
                <Route path="/historico" element={<History />} />
                <Route path="/comparar" element={<Compare />} />
                <Route path="/evolucao" element={<CompareMany />} />
                <Route path="/decidir" element={<Decide />} />
                <Route path="/retrospectiva/:ano" element={<YearReview />} />
                <Route path="/proxima" element={<NextRace />} />
                <Route path="/objetivos" element={<Goals />} />
                <Route path="/objetivos/novo" element={<GoalForm />} />
                <Route path="/objetivos/:id" element={<GoalDetail />} />
                <Route path="/objetivos/:id/editar" element={<GoalForm key="edit" />} />
                <Route path="/painel" element={<Painel />} />
                <Route path="/stories" element={<Stories />} />
                <Route path="/passaporte" element={<Passport />} />
                <Route path="/mapa" element={<RunsMap />} />
                <Route path="/provas-perto" element={<NearRaces />} />
                <Route path="/ciclo" element={<Cycle />} />
                <Route path="/desafios" element={<Challenges />} />
                <Route path="/desafios/entrar/:code" element={<JoinChallenge />} />
                <Route path="/desafios/:id" element={<ChallengeDetail />} />
                <Route path="/academia" element={<Ficha />} />
                <Route path="/academia/relatorio" element={<CoachReport />} />
                <Route path="/academia/editar" element={<FichaEdit />} />
                <Route path="/treinos" element={<Workouts />} />
                <Route path="/treinos/novo" element={<WorkoutForm />} />
                <Route path="/treinos/importar" element={<WorkoutImport />} />
                <Route path="/treinos/planejar" element={<WeekPlanner />} />
                <Route path="/treinos/:id" element={<WorkoutDetail />} />
                <Route path="/treinos/:id/editar" element={<WorkoutForm />} />
                <Route path="/treinos/:id/agora" element={<GymSession />} />
              </>
            )}
            <Route path="/ajustes" element={<Settings />} />
            <Route path="/ajustes/status" element={<SetupStatus />} />
            <Route path="/conta" element={<Account />} />
            <Route path="/lembretes" element={<Reminders />} />
            <Route path="/perfil" element={<Profile />} />
            <Route path="/privacidade" element={<Privacy />} />
            <Route path="/creditos" element={<Credits />} />
            <Route path="/pessoas-e-lugares" element={<PeoplePlaces />} />
            <Route path="*" element={store.status === 'ready' ? <NotFound /> : null} />
          </Routes>
          </Suspense>
        )}
      </div>
      <BottomNav />
      <SideNav />
      <ImportPrompt />
      <UpdatePrompt />
    </UIProvider>
  )
}

/** Atalho do ícone "Próxima prova": abre a próxima inscrição (ou o calendário). */
function NextRace() {
  const { races } = useStore()
  const next = nextConfirmed(races)
  return <Navigate to={next ? `/corridas/${next.id}` : '/corridas'} replace />
}

function NotFound() {
  return (
    <div className="page" style={{ paddingTop: 40 }}>
      <div className="card empty">
        <h2>Página não encontrada</h2>
        <p>Esse endereço não existe no app.</p>
        <Link to="/" className="btn btn-primary">Voltar ao início</Link>
      </div>
    </div>
  )
}
