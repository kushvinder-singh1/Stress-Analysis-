import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";

const api = axios.create({
  baseURL: "http://127.0.0.1:8000"
});

const initialScores = {
  q1: 0,
  q2: 0,
  q3: 0,
  q4: 0,
  q5: 0,
  q6: 0,
  q7: 0,
  q8: 0,
  q9: 0,
  q10: 0,
  sleep_trouble: 0,
  headaches_fatigue: 0,
  overwhelmed_exams: 0,
  lonely_unsupported: 0,
  irritated_frustrated: 0
};

const pssQuestions = [
  { field: "q1", text: "How often have you felt that you were unable to control important things in your life?" },
  { field: "q2", text: "How often have you felt nervous or stressed?" },
  { field: "q3", text: "How often have you felt confident about handling personal problems?" },
  { field: "q4", text: "How often have you felt that things were going your way?" },
  { field: "q5", text: "How often have you felt difficulties were piling up so high that you could not overcome them?" },
  { field: "q6", text: "How often have you felt that you were able to control irritations in your life?" },
  { field: "q7", text: "How often have you felt on top of things?" },
  { field: "q8", text: "How often have you been angered because of things that happened unexpectedly?" },
  { field: "q9", text: "How often have you felt difficulties were so high that you could not overcome them?" },
  { field: "q10", text: "How often have you felt that you could not cope with all the things you had to do?" }
];

const extraQuestions = [
  { field: "sleep_trouble", text: "Do you have trouble sleeping because of stress?" },
  { field: "headaches_fatigue", text: "Do you get headaches or feel fatigue often?" },
  { field: "overwhelmed_exams", text: "Do you feel overwhelmed by work or exams?" },
  { field: "lonely_unsupported", text: "Do you feel lonely or unsupported?" },
  { field: "irritated_frustrated", text: "How often have you felt irritated or frustrated?" }
];

const scaleLabels = ["0 = Never", "1 = Almost Never", "2 = Sometimes", "3 = Fairly Often", "4 = Very Often"];

const locations = ["College", "Hostel A", "Hostel B", "Library", "City Center"];

function App() {
  const [scores, setScores] = useState(initialScores);
  const [textResponse, setTextResponse] = useState("");
  const [result, setResult] = useState(null);
  const [dashboard, setDashboard] = useState([]);
  const [gisData, setGisData] = useState([]);
  const [location, setLocation] = useState(locations[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState("survey");
  const [lastPayload, setLastPayload] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [auth, setAuth] = useState(null);
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");

  const totalResponses = useMemo(
    () => dashboard.reduce((sum, item) => (sum += item.count), 0),
    [dashboard]
  );

  const pssScore = useMemo(() => {
    return (
      scores.q1 +
      scores.q2 +
      scores.q3 +
      scores.q4 +
      scores.q5 +
      scores.q6 +
      scores.q7 +
      scores.q8 +
      scores.q9 +
      scores.q10
    );
  }, [scores]);

  const symptomScore = useMemo(() => {
    return (
      scores.sleep_trouble +
      scores.headaches_fatigue +
      scores.overwhelmed_exams +
      scores.lonely_unsupported +
      scores.irritated_frustrated
    );
  }, [scores]);

  useEffect(() => {
    if (auth?.token) {
      api.defaults.headers.common.Authorization = `Bearer ${auth.token}`;
    } else {
      delete api.defaults.headers.common.Authorization;
    }
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    fetchDashboard();
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    if (view === "dashboard") {
      fetchDashboard();
    } else if (view === "gis" && auth.role === "admin") {
      fetchGis();
    }
  }, [view, auth]);

  const fetchDashboard = () => {
    api
      .get("/dashboard")
      .then((res) => setDashboard(res.data))
      .catch(() => setDashboard([]));
  };

  const fetchGis = () => {
    if (auth?.role !== "admin") return;
    api
      .get("/gis")
      .then((res) => setGisData(res.data))
      .catch(() => setGisData([]));
  };

  const handleChange = (field, value) => {
    setScores((prev) => ({
      ...prev,
      [field]: Number(value)
    }));
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await api.post("/auth/login", loginForm);
      setAuth(res.data);
      setView("survey");
    } catch (err) {
      setLoginError("Invalid credentials. Try admin/admin123 or student/student123.");
    }
  };

  const handleLogout = () => {
    setAuth(null);
    setResult(null);
    setDashboard([]);
    setFeedback(null);
    setGisData([]);
    setLastPayload(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...scores,
        location,
        text_response: textResponse || null
      };
      const res = await api.post("/submit_responses", payload);
      setResult(res.data);
      setLastPayload(payload);
      fetchDashboard();
      if (auth?.role === "admin") {
        fetchGis();
      }
    } catch (err) {
      setError("Could not reach backend. Make sure FastAPI is running on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  const handleFeedbackRequest = async () => {
    if (!lastPayload) {
      setFeedbackError("Submit the survey first to get tailored recommendations.");
      return;
    }
    setFeedbackError("");
    setFeedbackLoading(true);
    try {
      const res = await api.post("/feedback", lastPayload);
      setFeedback(res.data);
    } catch (err) {
      setFeedbackError("Could not fetch feedback. Ensure the backend is running.");
    } finally {
      setFeedbackLoading(false);
    }
  };

  if (!auth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-50 px-4">
        <div className="w-full max-w-md bg-slate-900/70 border border-slate-800 rounded-2xl p-6 shadow-2xl shadow-slate-950/40 space-y-4">
          <div>
            <h1 className="text-2xl font-semibold">Stress Insights Portal</h1>
            <p className="text-sm text-slate-400">Sign in to access the survey and dashboards.</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm text-slate-300">Username</label>
              <input
                value={loginForm.username}
                onChange={(e) => setLoginForm((prev) => ({ ...prev, username: e.target.value }))}
                className="w-full rounded-md border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                placeholder="student"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm text-slate-300">Password</label>
              <input
                type="password"
                value={loginForm.password}
                onChange={(e) => setLoginForm((prev) => ({ ...prev, password: e.target.value }))}
                className="w-full rounded-md border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                placeholder="student123"
              />
            </div>
            {loginError && <p className="text-sm text-red-400">{loginError}</p>}
            <button
              type="submit"
              className="w-full rounded-md bg-emerald-500 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-400"
            >
              Sign in
            </button>
          </form>
          <p className="text-xs text-slate-500">
            Demo accounts: <strong>student/student123</strong> or <strong>admin/admin123</strong>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 pt-4 pb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Stress Assessment Dashboard</h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Signed in as {auth.username} ({auth.role})
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-400">
            <button
              onClick={handleLogout}
              className="rounded-md border border-slate-700 px-3 py-1 text-slate-200 hover:border-emerald-400"
            >
              Logout
            </button>
          </div>
        </div>
        <div className="border-t border-slate-800 bg-slate-950/80">
          <div className="max-w-5xl mx-auto px-4 flex gap-2">
            {["survey", "dashboard", "feedback", auth.role === "admin" ? "gis" : null]
              .filter(Boolean)
              .map((tab) => (
                <button
                  key={tab}
                  className={`text-xs sm:text-sm py-2 border-b-2 transition-colors ${
                    view === tab
                      ? "border-emerald-400 text-emerald-300"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                  onClick={() => setView(tab)}
                >
                  {tab === "survey" && "Survey"}
                  {tab === "dashboard" && "Dashboard"}
                  {tab === "feedback" && "Feedback"}
                  {tab === "gis" && "GIS"}
                </button>
              ))}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto px-4 py-6 space-y-6">
        {view === "survey" && (
          <section className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 sm:p-6 shadow-lg shadow-slate-950/40">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-lg font-semibold">Stress Questionnaire</h2>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="hidden sm:inline">Scale:</span>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {scaleLabels.map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-4">
                {pssQuestions.map(({ field, text }, index) => (
                  <div
                    key={field}
                    className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-3 sm:px-4 sm:py-3"
                  >
                    <p className="text-sm font-medium mb-2">
                      {index + 1}. {text}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {[0, 1, 2, 3, 4].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => handleChange(field, v)}
                          className={`px-2.5 py-1 text-xs rounded-md border ${
                            scores[field] === v
                              ? "bg-emerald-500 border-emerald-400 text-slate-950"
                              : "border-slate-700 text-slate-200 hover:bg-slate-800"
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-base font-semibold">Additional symptom trackers</h3>
                  <p className="text-xs text-slate-400">Optional but helps personalise feedback.</p>
                </div>
                <div className="grid gap-3">
                  {extraQuestions.map(({ field, text }) => (
                    <div
                      key={field}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-3 sm:px-4 sm:py-3"
                    >
                      <p className="text-sm font-medium mb-2">{text}</p>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {[0, 1, 2, 3, 4].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleChange(field, v)}
                            className={`px-2.5 py-1 text-xs rounded-md border ${
                              scores[field] === v
                                ? "bg-sky-500 border-sky-400 text-slate-950"
                                : "border-slate-700 text-slate-200 hover:bg-slate-800"
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Campus location</label>
                  <select
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-md border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  >
                    {locations.map((loc) => (
                      <option key={loc}>{loc}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Current emotional state (optional)</label>
                  <input
                    type="text"
                    value={textResponse}
                    onChange={(e) => setTextResponse(e.target.value)}
                    className="w-full rounded-md border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    placeholder="Describe in one sentence"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs sm:text-sm text-slate-300">
                  <div>PSS score (q1–q10): {pssScore} / 40</div>
                  <div>Symptom score (additional section): {symptomScore} / 20</div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {loading ? "Submitting..." : "Submit Responses"}
                </button>
              </div>

              {error && <p className="text-sm text-red-400">{error}</p>}

              {result && (
                <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/80 p-4">
                  <h3 className="text-sm font-semibold mb-2">Latest prediction</h3>
                  <div className="grid gap-1 text-sm">
                    <span>Score: {result.score}</span>
                    <span>
                      Level:{" "}
                      <span
                        className={
                          result.level === "High"
                            ? "text-red-400 font-semibold"
                            : result.level === "Moderate"
                            ? "text-yellow-300 font-semibold"
                            : "text-emerald-400 font-semibold"
                        }
                      >
                        {result.level}
                      </span>
                    </span>
                  </div>
                </div>
              )}
            </form>
          </section>
        )}

        {view === "dashboard" && (
          <section className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 sm:p-6 shadow-lg shadow-slate-950/40 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold mb-1">Stress Overview</h2>
                <p className="text-xs text-slate-400">
                  {auth.role === "admin"
                    ? "Aggregated submissions from all locations."
                    : "Only your own submissions are shown here."}
                </p>
              </div>
              <div className="text-right text-xs text-slate-300">
                <p className="uppercase tracking-wide text-slate-400">Total responses</p>
                <p className="text-lg font-semibold">{totalResponses}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Low
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-yellow-300" /> Moderate
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-red-400" /> High
              </span>
            </div>

            <div className="mt-2 h-64 rounded-lg border border-slate-800 bg-slate-950/40 px-2 py-2">
              {dashboard && dashboard.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboard} barCategoryGap={30}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                    <XAxis dataKey="level" stroke="#9ca3af" />
                    <YAxis allowDecimals={false} stroke="#9ca3af" />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#020617", borderColor: "#1e293b", fontSize: 12 }}
                      cursor={{ fill: "#020617", opacity: 0.3 }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {dashboard.map((entry) => {
                        const level = entry.level;
                        const color =
                          level === "High"
                            ? "#f97373"
                            : level === "Moderate"
                            ? "#facc15"
                            : "#34d399";
                        return <Cell key={level} fill={color} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No data yet. Submit a survey to see the dashboard.
                </div>
              )}
            </div>
          </section>
        )}

        {view === "feedback" && (
          <section className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 sm:p-6 shadow-lg shadow-slate-950/40 flex flex-col gap-4">
            <div>
              <h2 className="text-lg font-semibold mb-1">Personalised Feedback</h2>
              <p className="text-xs text-slate-400">Generate actionable tips based on your most recent answers.</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleFeedbackRequest}
                disabled={feedbackLoading}
                className="inline-flex items-center justify-center rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-400 disabled:opacity-60"
              >
                {feedbackLoading ? "Generating..." : "Get Recommendations"}
              </button>
              <span className="text-xs text-slate-400">
                {lastPayload ? "Using your latest answers." : "Fill and submit the survey first."}
              </span>
            </div>

            {feedbackError && <p className="text-sm text-red-400">{feedbackError}</p>}

            {feedback && (
              <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                <div className="flex items-baseline gap-2">
                  <p className="text-sm text-slate-400 uppercase tracking-wide">Stress level</p>
                  <p
                    className={`text-base font-semibold ${
                      feedback.level === "High"
                        ? "text-red-400"
                        : feedback.level === "Moderate"
                        ? "text-yellow-300"
                        : "text-emerald-400"
                    }`}
                  >
                    {feedback.level}
                  </p>
                </div>
                <ul className="space-y-2 text-sm text-slate-200">
                  {feedback.recommendations.map((tip, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="text-emerald-400">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {view === "gis" && auth.role === "admin" && (
          <section className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 sm:p-6 shadow-lg shadow-slate-950/40 flex flex-col gap-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-lg font-semibold mb-1">Campus Stress Map</h2>
                <p className="text-xs text-slate-400">Average PSS scores grouped by reported location.</p>
              </div>
              <button
                onClick={fetchGis}
                className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:border-emerald-400"
              >
                Refresh data
              </button>
            </div>

            <div className="h-72 rounded-lg overflow-hidden border border-slate-800">
              {gisData.length > 0 ? (
                <MapContainer
                  center={[gisData[0].lat, gisData[0].lng]}
                  zoom={14}
                  className="h-full w-full"
                  scrollWheelZoom={false}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/">OSM</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  {gisData.map((point) => (
                    <CircleMarker
                      key={point.location}
                      center={[point.lat, point.lng]}
                      radius={8}
                      pathOptions={{
                        color:
                          point.stress >= 27
                            ? "#f87171"
                            : point.stress >= 14
                            ? "#facc15"
                            : "#34d399"
                      }}
                    >
                      <Popup>
                        <p className="font-semibold">{point.location}</p>
                        <p>Avg score: {point.stress}</p>
                      </Popup>
                    </CircleMarker>
                  ))}
                </MapContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No GIS data yet. Submit surveys with different locations.
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;


