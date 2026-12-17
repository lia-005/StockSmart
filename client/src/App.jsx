import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Package, ArrowLeftRight, ChartNoAxesCombined, LogOut, Plus,
  Search, Bell, Menu, X, TrendingUp, Boxes, IndianRupee, AlertTriangle,
  ArrowDownToLine, ArrowUpFromLine, Pencil, Trash2, RefreshCw, ChevronDown,
  Store, ShieldCheck, Sparkles, CalendarDays
} from "lucide-react";
import { request, unwrap } from "./api";
import { completeSkuCheckDigit } from "./sku";
import { getDashboardDestination } from "./dashboardNavigation";

const money = (paise=0) => new Intl.NumberFormat("en-IN", {
  style:"currency",
  currency:"INR",
  maximumFractionDigits:2
}).format(Number(paise || 0) / 100);
const number = (v=0) => new Intl.NumberFormat("en-IN").format(Number(v || 0));
const DEFAULT_GST_RATES = { Electronics:18, Stationery:12, Accessories:18, Other:5 };
const escapeHtml = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const createInvoiceItem = product => ({
  productId: product?._id || product?.id || "",
  quantity: "1",
  unitPrice: product ? (Number(product.sellingPrice || 0) / 100).toFixed(2) : "",
  gstRate: String(DEFAULT_GST_RATES[product?.category] ?? 0),
  discount: "0"
});
const getList = (d, key) => {
  const x = d?.[key] ?? d?.data?.[key] ?? d?.data ?? d;
  return Array.isArray(x) ? x : (Array.isArray(x?.items) ? x.items : []);
};
const nav = [
  ["Dashboard", LayoutDashboard], ["Products", Package],
  ["Stock movements", ArrowLeftRight], ["Sales report", ChartNoAxesCombined],
  ["Invoices", IndianRupee]
];
const localDateKey = (value) => {
  const d = new Date(value);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const panelStyle = {
  position: "absolute",
  top: "48px",
  right: "0",
  width: "300px",
  maxHeight: "420px",
  overflowY: "auto",
  background: "#ffffff",
  color: "#172033",
  padding: "18px",
  borderRadius: "12px",
  boxShadow: "0 8px 30px rgba(0,0,0,0.16)",
  border: "1px solid #e5e7eb",
  zIndex: 1000
};

const inputStyle = {
  width: "100%",
  padding: "10px",
  marginTop: "8px",
  marginBottom: "12px",
  border: "1px solid #d1d5db",
  borderRadius: "7px"
};

const itemStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  padding: "10px 0",
  borderBottom: "1px solid #eeeeee"
};

function App() {
  const [token, setToken] = useState(localStorage.getItem("stocksmart_token"));
  const [user, setUser] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
const [showCalendar, setShowCalendar] = useState(false);
const [showNotifications, setShowNotifications] = useState(false);
  const [page, setPage] = useState("Dashboard");
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({});
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [lowOnly, setLowOnly] = useState(false);
  const [modal, setModal] = useState("");
  const [editing, setEditing] = useState(null);
  const [authMode, setAuthMode] = useState("login");

  const [selectedDate, setSelectedDate] = useState(
  new Date().getFullYear() + "-" +
  String(new Date().getMonth() + 1).padStart(2, "0") + "-" +
  String(new Date().getDate()).padStart(2, "0")
);
  const dailyMovements = movements.filter(
    (m) => m.createdAt && localDateKey(m.createdAt) === selectedDate
  );
  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3200); };
  const loadAll = async () => {
    setBusy(true);
    setStatsLoading(true);
    setStatsError("");
    try {
      const [p, s, m] = await Promise.all([
        request("/products"), request("/dashboard/stats"), request("/movements").catch(() => ({ data: [] }))
      ]);
      setProducts(getList(p, "products"));
      setStats(unwrap(s, "stats") || s?.data || s || {});
      setMovements(getList(m, "movements"));
    } catch (e) {
      // Load each screen independently so one optional endpoint does not block the app.
      try { const p = await request("/products"); setProducts(getList(p, "products")); } catch {}
      try { const s = await request("/dashboard/stats"); setStats(unwrap(s, "stats") || s); } catch (error) { setStatsError(error.message); }
      notify(e.message);
    } finally { setBusy(false); setStatsLoading(false); }
  };
  const loadSalesReport = async (query = "") => {
    setReportLoading(true);
    setReportError("");
    try {
      const data = await request(`/reports/sales${query}`);
      setReport(unwrap(data, "report") || data);
    } catch (error) {
      setReportError(error.message);
      notify(error.message);
    } finally {
      setReportLoading(false);
    }
  };
  useEffect(() => {
    if (!token) return;
    request("/auth/me")
      .then(d => setUser(unwrap(d, "user") || d.user || d))
      .catch(e => {
        if (e.status === 401) {
          localStorage.removeItem("stocksmart_token");
          setToken(null);
          setUser(null);
        }
      });
    loadAll();
  }, [token]);
  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null);
      setUser(null);
      setProducts([]);
      setMovements([]);
      setStats({});
      setReport(null);
      setInvoices([]);
      setModal("");
      setPage("Dashboard");
    };
    window.addEventListener("stocksmart:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("stocksmart:unauthorized", handleUnauthorized);
  }, []);
  useEffect(() => {
    if (page !== "Sales report" || !token) return;
    loadSalesReport();
  }, [page, token]);
  useEffect(() => {
    if (page !== "Invoices" || !token) return;
    request("/invoices")
      .then(d => setInvoices(getList(d, "invoices")))
      .catch(e => notify(e.message));
  }, [page, token]);

  const logout = () => {
    localStorage.removeItem("stocksmart_token"); setToken(null); setUser(null);
    setProducts([]); setMovements([]); setStats({}); setReport(null); setInvoices([]);
    setReportError(""); setSearch(""); setCategory("All"); setLowOnly(false);
    setModal(""); setEditing(null); setShowProfile(false); setShowCalendar(false);
    setShowNotifications(false); setMobileNav(false); setPage("Dashboard");
  };
  if (!token) return <AuthScreen mode={authMode} setMode={setAuthMode} onSuccess={(t,u) => {
    localStorage.setItem("stocksmart_token", t); setToken(t); setUser(u);
  }} notify={notify} />;

  const filtered = products.filter(p => {
    const q = search.toLowerCase();
    const match = `${p.name || ""} ${p.sku || ""}`.toLowerCase().includes(q);
    return match && (category === "All" || p.category === category) && (!lowOnly || Number(p.quantity || 0) < Number(p.lowStockThreshold || 0));
  });
  const lowCount = products.filter(p => Number(p.quantity || 0) < Number(p.lowStockThreshold || 0)).length;
  const displayStats = {
    totalProducts: stats.totalProducts ?? products.length,
    totalUnits: stats.totalUnits ?? stats.totalStock ?? products.reduce((a,p)=>a+Number(p.quantity||0),0),
    stockValue: stats.stockValue ?? stats.totalStockValue ?? 0,
    totalProfit: stats.totalProfit ?? stats.profit ?? 0,
    lowStockCount: stats.lowStockCount ?? lowCount,
    unitsSoldLast7Days: stats.unitsSoldLast7Days ?? stats.unitsSold ?? 0
  };

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
      <div className="brand"><div className="brand-icon"><Boxes size={21}/></div><div><b>StockSmart</b><small>INVENTORY MANAGEMENT</small></div>      <button className="mobile-close" type="button" aria-label="Close navigation" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="workspace"><div className="store-icon"><Store size={17}/></div><div><b>{user?.shopName || "My Store"}</b><small>Workspace</small></div><ChevronDown size={15}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(([label,Icon])=><button key={label} className={`nav-link ${page===label?"active":""}`} onClick={()=>{setPage(label);setMobileNav(false)}}><Icon size={18}/><span>{label}</span>{label==="Products" && <span className="nav-count">{products.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-symbol"><Sparkles size={17}/></div><b>Keep your stock smart</b><p>Track every item and stay ahead of low stock.</p></div><div className="profile"><div className="avatar">{(user?.name || "U").slice(0,1).toUpperCase()}</div><div className="profile-info"><b>{user?.name || "Store Owner"}</b><small>{user?.email || "StockSmart account"}</small></div><button title="Logout" onClick={logout}><LogOut size={17}/></button></div></div>
    </aside>
    {mobileNav && <div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main">
  
<header className="topbar">
  <div className="top-left">
    <button className="menu-btn" type="button" aria-label="Open navigation" onClick={() => setMobileNav(true)}>
      <Menu />
    </button>
    <div>
      <div className="eyebrow">YOUR BUSINESS AT A GLANCE</div>
      <h1>{page}</h1>
    </div>
  </div>

  <div className="top-actions" style={{ position: "relative" }}>
    {/* Calendar */}
    <button
      className="date-pill"
      onClick={() => {
        setShowCalendar(!showCalendar);
        setShowProfile(false);
        setShowNotifications(false);
      }}
    >
      <CalendarDays size={15} />
      {new Date(selectedDate + "T12:00:00").toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      })}
    </button>

    {showCalendar && (
      <div style={panelStyle}>
        <h3>Daily stock records</h3>
        <label>Select date</label>
        <input
          type="date"
          value={selectedDate}
          onChange={e => setSelectedDate(e.target.value)}
          style={inputStyle}
        />

        <h4>Activity on selected date</h4>

        {dailyMovements.length ? dailyMovements.map((m, i) => (
          <div key={m._id || i} style={itemStyle}>
            <b>{m.product?.name || m.productName || "Product"}</b>
            <small>
              {m.type} · Quantity: {Math.abs(m.quantity)}
            </small>
          </div>
        )) : (
          <p className="muted">No stock records for this date.</p>
        )}
      </div>
    )}

    {/* Notifications */}
    <button
      className="icon-btn"
      onClick={() => {
        setShowNotifications(!showNotifications);
        setShowCalendar(false);
        setShowProfile(false);
      }}
    >
      <Bell size={18} />
      {lowCount > 0 && <i />}
    </button>

    {showNotifications && (
      <div style={panelStyle}>
        <h3>Notifications</h3>

        <h4>Low stock alerts</h4>
        {products.filter(
          p => Number(p.quantity || 0) < Number(p.lowStockThreshold || 0)
        ).length ? products.filter(
          p => Number(p.quantity || 0) < Number(p.lowStockThreshold || 0)
        ).map(p => (
          <div key={p._id || p.id} style={itemStyle}>
            <b>{p.name}</b>
            <small>
              Only {p.quantity} units left. Threshold: {p.lowStockThreshold}
            </small>
          </div>
        )) : <p className="muted">No low stock alerts.</p>}

        <h4>Recent activity</h4>
        {movements.slice(0, 5).map((m, i) => (
          <div key={m._id || i} style={itemStyle}>
            <b>{m.product?.name || m.productName || "Product"}</b>
            <small>{m.type} · {Math.abs(m.quantity)} units</small>
          </div>
        ))}
      </div>
    )}

    {/* Profile */}
    <button
      className="avatar top-avatar"
      onClick={() => {
        setShowProfile(!showProfile);
        setShowCalendar(false);
        setShowNotifications(false);
      }}
    >
      {(user?.name || "U").slice(0, 1).toUpperCase()}
    </button>

    {showProfile && (
      <div style={panelStyle}>
        <h3>My Profile</h3>
        <div style={itemStyle}>
          <b>{user?.name || "Store Owner"}</b>
          <small>{user?.email || "StockSmart account"}</small>
          <small>{user?.shopName || "My Store"}</small>
        </div>

        <button
          className="secondary-btn"
          style={{ width: "100%" }}
          onClick={logout}
        >
          <LogOut size={15} /> Logout
        </button>
      </div>
    )}
  </div>
</header>

      <div className="content">
        {page==="Dashboard" && <Dashboard stats={displayStats} products={products} movements={movements} lowCount={lowCount} setPage={setPage} setLowOnly={setLowOnly} refresh={loadAll} busy={busy} loading={statsLoading} error={statsError}/>}
        {page==="Products" && <Products products={filtered} allCount={products.length} search={search} setSearch={setSearch} category={category} setCategory={setCategory} lowOnly={lowOnly} setLowOnly={setLowOnly} onAdd={()=>{setEditing(null);setModal("product")}} onEdit={p=>{setEditing(p);setModal("product")}} onDelete={async p=>{if(!confirm(`Archive ${p.name}? Historical sales, invoices and movement records will be preserved. The product will no longer appear in active inventory.`))return false;try{await request(`/products/${p._id||p.id}`,{method:"DELETE"});notify("Product archived; history preserved");await loadAll();return true}catch(e){notify(e.message);return false}}} />}
        {page==="Stock movements" && <Movements movements={movements} products={products} onAdd={()=>setModal("movement")} refresh={loadAll}/>}
        {page==="Sales report" && <SalesReport report={report} loading={reportLoading} error={reportError} onRetry={loadSalesReport}/>}
        {page==="Invoices" && <Invoices invoices={invoices} onAdd={()=>setModal("invoice")} refresh={async()=>{try{const d=await request("/invoices");setInvoices(getList(d,"invoices"))}catch(e){notify(e.message)}}} notify={notify}/>}
      </div>
      <footer>© {new Date().getFullYear()} StockSmart <span>Simple inventory. Smarter business.</span></footer>
    </main>
    {modal==="product" && <ProductModal product={editing} onClose={()=>setModal("")} onSaved={()=>{setModal("");loadAll();notify(editing?"Product updated":"Product added")}} notify={notify}/>}
    {modal==="movement" && <MovementModal products={products} onClose={()=>setModal("")} onSaved={()=>{setModal("");loadAll();notify("Stock movement recorded")}} notify={notify}/>}
    {modal==="invoice" && <InvoiceModal products={products} onClose={()=>setModal("")} onSaved={()=>{setModal("");loadAll();request("/invoices").then(d=>setInvoices(getList(d,"invoices")));notify("Invoice created")}} notify={notify}/>}
    {toast && <div className="toast">{toast}</div>}
  </div>;
}

function AuthScreen({mode,setMode,onSuccess,notify}) {
  const [form,setForm]=useState({name:"",shopName:"",email:"",password:""});
  const [loading,setLoading]=useState(false);
  const change=e=>setForm({...form,[e.target.name]:e.target.value});
  const submit=async e=>{e.preventDefault();setLoading(true);try{
    const d=await request(`/auth/${mode==="login"?"login":"register"}`,{method:"POST",body:JSON.stringify(form)});
    const token=d.token||d.data?.token; if(!token) throw new Error("Token not returned by server");
    onSuccess(token,d.user||d.data?.user||null);
  }catch(err){notify(err.message);alert(err.message)}finally{setLoading(false)}};
  return <div className="auth-page"><div className="auth-decoration"><div className="auth-orb orb-one"/><div className="auth-orb orb-two"/><div className="auth-brand"><div className="brand-icon"><Boxes size={22}/></div><b>StockSmart</b></div><div className="auth-copy"><span className="mini-tag"><Sparkles size={14}/> INVENTORY, MADE SIMPLE</span><h1>Make every<br/><em>stock count.</em></h1><p>One clear view of your products, stock movement and business performance.</p><div className="auth-proof"><ShieldCheck size={18}/> Your store data, organized in one place.</div></div><div className="auth-decoration-foot">BUILT FOR SMALL BUSINESSES</div></div>
  <div className="auth-panel"><form className="auth-form" onSubmit={submit}><div className="form-logo"><div className="brand-icon"><Boxes size={20}/></div><span>StockSmart</span></div><div className="eyebrow">WELCOME {mode==="login"?"BACK":"ABOARD"}</div><h2>{mode==="login"?"Sign in to your store":"Create your account"}</h2><p className="muted">{mode==="login"?"Enter your details to access your dashboard.":"Start managing your inventory with confidence."}</p>
  {mode==="register"&&<><label>Your name</label><input name="name" placeholder="e.g. Dipannita" value={form.name} onChange={change} required/><label>Shop name</label><input name="shopName" placeholder="e.g. Smart Electronics" value={form.shopName} onChange={change} required/></>}
  <label>Email address</label><input type="email" name="email" placeholder="you@example.com" value={form.email} onChange={change} required/>  <label>Password</label><input type="password" name="password" placeholder="Minimum 8 characters" value={form.password} onChange={change} required minLength="8" maxLength="72"/><button className="primary-btn full" disabled={loading}>{loading?"Please wait…":mode==="login"?"Sign in":"Create account"} <span>→</span></button><div className="auth-switch">{mode==="login"?"New to StockSmart?":"Already have an account?"} <button type="button" onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Create account":"Sign in"}</button></div><div className="secure-note"><ShieldCheck size={14}/> Secure access to your inventory</div></form></div></div>;
}

function StatCard({label,value,sub,Icon,tone="blue",onClick,isActive}) { const content=<><span className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}><Icon size={18}/></span></span><span className="stat-value">{value}</span><span className="stat-sub">{sub}</span></>; return onClick?<button type="button" className={`stat-card stat-card-action ${isActive?"active":""}`} aria-pressed={isActive===undefined?undefined:Boolean(isActive)} onClick={onClick}>{content}</button>:<div className="stat-card">{content}</div>; }

function Dashboard({stats,products,movements,lowCount,setPage,setLowOnly,refresh,busy,loading,error}) {
  const low=products.filter(p=>Number(p.quantity||0)<Number(p.lowStockThreshold||0)).slice(0,5);
  const recent=movements.slice(0,5);
  const navigate=(card)=>{
    const destination=getDashboardDestination(card);
    if(!destination) return;
    if(destination.lowOnly!==undefined) setLowOnly(destination.lowOnly);
    setPage(destination.page);
  };
  return <><div className="welcome-row"><div><h2>Good {new Date().getHours()<12?"morning":new Date().getHours()<17?"afternoon":"evening"} 👋</h2><p>Here's what's happening with your inventory today.</p></div><button className="secondary-btn" onClick={refresh}><RefreshCw size={15}/> Refresh</button></div>
  {loading&&<div className="panel detail-loading" role="status">Loading dashboard statistics…</div>}
  {error&&<div className="panel detail-error" role="alert"><p>{error}</p><button type="button" className="secondary-btn" onClick={refresh}>Retry</button></div>}
  {!loading&&!error&&<div className="stats-grid"><StatCard label="Total products" value={number(stats.totalProducts)} sub="Products in your catalogue" Icon={Package} onClick={()=>navigate("totalProducts")}/><StatCard label="Units in stock" value={number(stats.totalUnits)} sub="Across all products" Icon={Boxes} tone="purple" onClick={()=>navigate("unitsInStock")}/><StatCard label="Stock value" value={money(stats.stockValue)} sub="At weighted average cost" Icon={IndianRupee} tone="green" onClick={()=>navigate("stockValue")}/><StatCard label="Total profit" value={money(stats.totalProfit)} sub="From recorded sales" Icon={TrendingUp} tone="orange" onClick={()=>navigate("totalProfit")}/></div>}
  <div className="stats-strip"><button type="button" className="stats-strip-card" onClick={()=>navigate("lowStockItems")}><span className="strip-icon warning"><AlertTriangle size={17}/></span><span className="stats-strip-content"><b>{number(stats.lowStockCount)}</b><small>Low stock items</small></span></button><button type="button" className="stats-strip-card" onClick={()=>navigate("unitsSoldLast7Days")}><span className="strip-icon green"><ArrowUpFromLine size={17}/></span><span className="stats-strip-content"><b>{number(stats.unitsSoldLast7Days)}</b><small>Units sold in last 7 days</small></span></button><button onClick={()=>setPage("Products")}>View inventory <span>→</span></button></div>
  <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h3>Low stock alerts</h3><p>Products that may need a restock</p></div><button className="text-btn" onClick={()=>setPage("Products")}>View all →</button></div>{low.length?low.map(p=><div className="product-alert" key={p._id||p.id}><div className="product-avatar">{(p.name||"P").slice(0,1).toUpperCase()}</div><div className="alert-name"><b>{p.name}</b><small>{p.sku}</small></div><div className="alert-qty"><b>{number(p.quantity)}</b><small>Threshold: {p.lowStockThreshold}</small></div><span className="status-badge danger">Low stock</span></div>):<Empty icon={ShieldCheck} title="Stock levels look good" text="No products are currently below their low-stock threshold."/>}</section>
  <section className="panel"><div className="panel-heading"><div><h3>Recent activity</h3><p>Your latest stock movements</p></div><button className="text-btn" onClick={()=>setPage("Stock movements")}>See all →</button></div>{recent.length?recent.map((m,i)=><div className="activity-row" key={m._id||m.id||i}><div className={`activity-icon ${m.type==="sale"?"sale":m.type==="in"?"stockin":"adjust"}`}>{m.type==="sale"?<ArrowUpFromLine size={16}/>:m.type==="in"?<ArrowDownToLine size={16}/>:<RefreshCw size={16}/>}</div><div className="activity-text"><b>{m.product?.name||m.productName||"Stock movement"}</b><small>{m.type||"movement"} · {m.note||"No note"}</small></div><strong className={m.type==="sale"?"negative":"positive"}>{m.type==="sale"?"−":"+"}{number(m.quantity)}</strong></div>):<Empty icon={ArrowLeftRight} title="No activity yet" text="Stock movements will appear here."/>}</section></div></>;
}

function Empty({icon:Icon,title,text}) {return <div className="empty"><div><Icon size={21}/></div><b>{title}</b><p>{text}</p></div>}

function Products({products,allCount,search,setSearch,category,setCategory,lowOnly,setLowOnly,onAdd,onEdit,onDelete}) {
 const [selectedProduct,setSelectedProduct]=useState(null);
 const [productMovements,setProductMovements]=useState([]);
 const [historyLoading,setHistoryLoading]=useState(false);
 const [historyError,setHistoryError]=useState("");
 const [historyPage,setHistoryPage]=useState(1);
 const [historyPages,setHistoryPages]=useState(1);
 const loadProductMovements=async (product,page=1)=>{
   setHistoryLoading(true);
   setHistoryError("");
   try {
     const data=await request(`/movements?productId=${encodeURIComponent(product._id||product.id)}&page=${page}&limit=50`);
     setProductMovements(current=>page===1?getList(data,"movements"):[...current,...getList(data,"movements")]);
     setHistoryPage(data.page||page);
     setHistoryPages(data.pages||1);
   } catch(error) {
     setHistoryError(error.message);
   } finally {
     setHistoryLoading(false);
   }
 };
 const openProduct=product=>{
   setSelectedProduct(product);
   setProductMovements([]);
   loadProductMovements(product);
 };
 if(selectedProduct) return <ProductDetails
   product={selectedProduct}
   movements={productMovements}
   loading={historyLoading}
   error={historyError}
   onRetry={()=>loadProductMovements(selectedProduct)}
   onLoadMore={()=>loadProductMovements(selectedProduct,historyPage+1)}
   historyPage={historyPage}
   historyPages={historyPages}
   onBack={()=>setSelectedProduct(null)}
   onEdit={()=>{setSelectedProduct(null);onEdit(selectedProduct)}}
   onDelete={async()=>{if(await onDelete(selectedProduct))setSelectedProduct(null)}}
 />;
 return <><div className="page-intro"><div><h2>Your product catalogue</h2><p>Manage products, prices and stock thresholds.</p></div><button className="primary-btn" onClick={onAdd}><Plus size={17}/> Add product</button></div>
 <div className="toolbar"><div className="search-box"><Search size={17}/><input placeholder="Search product name or SKU…" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={category} onChange={e=>setCategory(e.target.value)}><option>All</option>{["Electronics","Stationery","Accessories","Other"].map(x=><option key={x}>{x}</option>)}</select><label className="check-filter"><input type="checkbox" checked={lowOnly} onChange={e=>setLowOnly(e.target.checked)}/> Low stock only</label><span className="result-count">{products.length} of {allCount} products</span></div>
 <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>SKU</th><th>CATEGORY</th><th>SELLING PRICE</th><th>QUANTITY</th><th>STATUS</th><th></th></tr></thead><tbody>{products.map(p=>{const low=Number(p.quantity||0)<Number(p.lowStockThreshold||0);return <tr key={p._id||p.id} className="clickable-data-row" onClick={()=>openProduct(p)}><td><div className="table-product"><div className="product-avatar">{(p.name||"P").slice(0,1).toUpperCase()}</div><button type="button" className="text-btn product-name-action" aria-label={`View product ${p.name}`} onClick={event=>{event.stopPropagation();openProduct(p)}}>{p.name}</button></div></td><td className="sku">{p.sku}</td><td><span className="category-pill">{p.category}</span></td><td className="price">{money(p.sellingPrice)}</td><td><b>{number(p.quantity)}</b><small className="threshold">Threshold: {p.lowStockThreshold??0}</small></td><td><span className={`status-badge ${low?"danger":"good"}`}>{low?"Low stock":"In stock"}</span></td><td><div className="row-actions"><button title="Edit" onClick={event=>{event.stopPropagation();onEdit(p)}}><Pencil size={15}/></button><button title="Delete" onClick={event=>{event.stopPropagation();onDelete(p)}}><Trash2 size={15}/></button></div></td></tr>})}</tbody></table>{!products.length&&<Empty icon={Package} title="No products found" text="Try changing your search or add your first product."/>}</div></>;
}

function ProductDetails({product,movements,loading,error,onRetry,onLoadMore,historyPage,historyPages,onBack,onEdit,onDelete}) {
 const quantity=Number(product.quantity||0);
 const threshold=Number(product.lowStockThreshold||0);
 const low=quantity<threshold;
 const status=quantity<=0?"Out of stock":low?"Low stock":"In stock";
 const statusTone=quantity<=0||low?"danger":"good";
 const groups=[
   {type:"in",title:"Stock-in records",empty:"No stock-in records for this product."},
   {type:"sale",title:"Sales records",empty:"No sales recorded for this product."},
   {type:"adjustment",title:"Adjustment records",empty:"No adjustments recorded for this product."}
 ];
 return <section className="product-detail">
   <div className="page-intro product-detail-heading">
     <div><button type="button" className="text-btn detail-back" onClick={onBack}>← Back to products</button><h2>Product details</h2><p>Product information and complete stock activity.</p></div>
     <div className="button-row"><button type="button" className="secondary-btn" onClick={onEdit}><Pencil size={14}/> Edit product</button><button type="button" className="secondary-btn" onClick={onDelete}><Trash2 size={14}/> Delete product</button></div>
   </div>
   <section className="panel product-detail-summary">
     <div className="product-detail-name"><div className="product-avatar">{(product.name||"P").slice(0,1).toUpperCase()}</div><div><h3>{product.name}</h3><span>{product.sku}</span></div></div>
     <div className="product-detail-grid">
       <div><small>CATEGORY</small><b>{product.category}</b></div>
       <div><small>SELLING PRICE</small><b>{money(product.sellingPrice)}</b></div>
       <div><small>AVAILABLE QUANTITY</small><b>{number(quantity)}</b></div>
       <div><small>LOW-STOCK THRESHOLD</small><b>{number(threshold)}</b></div>
       <div><small>STOCK VALUE</small><b>{money(product.stockValue)}</b></div>
       <div><small>WEIGHTED AVERAGE COST</small><b>{quantity>0?money(Math.round(Number(product.stockValue||0)/quantity)):"—"}</b></div>
       <div><small>STOCK STATUS</small><span className={`status-badge ${statusTone}`}>{status}</span></div>
     </div>
   </section>
   <div className="product-history-heading"><div><h3>Stock movement history</h3><p>Stock-in, sales and adjustments are listed separately.</p></div>{!loading&&<span>{movements.length} records</span>}</div>
   {loading&&<div className="panel detail-loading" role="status">Loading stock movement history…</div>}
   {error&&<div className="panel detail-error" role="alert"><p>{error}</p><button type="button" className="secondary-btn" onClick={onRetry}>Retry</button></div>}
   {!loading&&!error&&groups.map(group=>{
     const records=movements.filter(movement=>movement.type===group.type);
     return <section className="table-wrap product-history-table" key={group.type}>
       <div className="table-title"><h3>{group.title}</h3><span>{records.length} records</span></div>
       <table><thead><tr><th>DATE</th><th>QUANTITY</th><th>UNIT COST / PRICE</th><th>COST REMOVED</th><th>PROFIT</th><th>NOTE</th></tr></thead>
         <tbody>{records.map(movement=><tr key={movement._id}>
           <td>{movement.createdAt?new Date(movement.createdAt).toLocaleString("en-IN"):"—"}</td>
           <td>{number(movement.quantity)}</td>
           <td>{movement.unitCostPaise!=null?money(movement.unitCostPaise):movement.unitPrice!=null?money(movement.unitPrice):"—"}</td>
           <td>{movement.costRemoved!=null?money(movement.costRemoved):"—"}</td>
           <td>{movement.profit!=null?money(movement.profit):"—"}</td>
           <td>{movement.note||"—"}</td>
         </tr>)}</tbody>
       </table>
       {!records.length&&<Empty icon={ArrowLeftRight} title={group.empty} text="New records will appear here after this type of movement."/>}
     </section>;
   })}
     {!loading&&historyPage<historyPages&&<div className="modal-actions"><button type="button" className="secondary-btn" onClick={onLoadMore}>Load more history</button></div>}
 </section>;
}

function Movements({movements,products,onAdd}) {
 const [type,setType]=useState("All");
 const [productId,setProductId]=useState("All");
 const [page,setPage]=useState(1);
 const [history,setHistory]=useState(movements);
 const [pages,setPages]=useState(1);
 useEffect(()=>{
   const params=new URLSearchParams({page:"1",limit:"50"});
   if(type!=="All") params.set("type",type);
   if(productId!=="All") params.set("productId",productId);
   request(`/movements?${params}`).then(data=>{
     setHistory(getList(data,"movements"));
     setPages(data.pages||1);
     setPage(1);
   }).catch(()=>{});
 },[type,productId]);
 const loadMore=async()=>{
   const next=page+1;
   const params=new URLSearchParams({page:String(next),limit:"50"});
   if(type!=="All") params.set("type",type);
   if(productId!=="All") params.set("productId",productId);
   try{
     const data=await request(`/movements?${params}`);
     setHistory(current=>[...current,...getList(data,"movements")]);
     setPages(data.pages||1); setPage(next);
   }catch(error){}
 };
 const filtered=history.filter(m=>{
   const matchesType=type==="All"||m.type===type;
   const movementProductId=m.product?._id||m.product||m.productId;
   return matchesType&&(productId==="All"||String(movementProductId)===String(productId));
 });
 return <><div className="page-intro"><div><h2>Stock movement history</h2><p>Track every stock-in, sale and adjustment.</p></div><button className="primary-btn" onClick={onAdd}><Plus size={17}/> Record movement</button></div>
 <div className="toolbar"><select value={type} onChange={e=>setType(e.target.value)}><option>All</option><option value="in">Stock in</option><option value="sale">Sale</option><option value="adjustment">Adjustment</option></select><select value={productId} onChange={e=>setProductId(e.target.value)}><option value="All">All products</option>{products.map(p=><option key={p._id||p.id} value={p._id||p.id}>{p.name}</option>)}</select><span className="result-count">{filtered.length} movements</span></div>
 <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>TYPE</th><th>QUANTITY</th><th>NOTE</th><th>DATE</th></tr></thead><tbody>{filtered.map((m,i)=><tr key={m._id||m.id||i}><td><b>{m.product?.name||m.productName||products.find(p=>(p._id||p.id)===m.product)?.name||"Product"}</b></td><td><span className={`status-badge ${m.type==="sale"?"danger":m.type==="in"?"good":"neutral"}`}>{m.type}</span></td><td><b>{number(m.quantity)}</b></td><td className="muted-cell">{m.note||"—"}</td><td>{m.createdAt?new Date(m.createdAt).toLocaleString("en-IN"):"—"}</td></tr>)}</tbody></table>{!filtered.length&&<Empty icon={ArrowLeftRight} title="No stock movements found" text="Change the filters or record a new movement."/>}{page<pages&&<div className="modal-actions"><button type="button" className="secondary-btn" onClick={loadMore}>Load more history</button></div>}</div></>;
}

function SalesReport({report,loading,error,onRetry}) {
 const rows=report?.sales||report?.items||report?.data?.sales||[];
 const totals=report?.totals||report?.data?.totals||{};
 const [selectedMetric,setSelectedMetric]=useState(null);
 const [selectedSale,setSelectedSale]=useState(null);
 const [from,setFrom]=useState("");
 const [to,setTo]=useState("");
 const [complete,setComplete]=useState(false);
 const openSale=sale=>{setSelectedSale(sale);setSelectedMetric(null)};
 const applyPeriod=()=> {
   if (!complete && from && to && from > to) return;
   const params=new URLSearchParams();
   if (complete) params.set("all","true");
   else { if(from) params.set("from",from); if(to) params.set("to",to); }
   onRetry(params.toString()?`?${params.toString()}`:"");
 };
 const exportCsv=()=> {
   const safe=(value)=> {
     let text=String(value??"");
     if (/^[=+\-@]/.test(text)) text=`'${text}`;
     return `"${text.replaceAll('"','""')}"`;
   };
   const header=["Date","Product","Quantity","Unit price","Taxable","GST","CGST","SGST","IGST","Profit","Invoice"];
   const csv=[header,...rows.map(sale=>[
     sale.date?new Date(sale.date).toISOString().slice(0,10):"",
     sale.productName||sale.product?.name||"Product",
     sale.quantity,
     (sale.unitPrice||0)/100,
     (sale.taxableAmount||0)/100,
     (sale.gstAmount||0)/100,
     (sale.cgst||0)/100,
     (sale.sgst||0)/100,
     (sale.igst||0)/100,
     (sale.profit||0)/100,
     sale.invoiceNumber||""
   ])].map(row=>row.map(safe).join(",")).join("\n");
   const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
   const link=document.createElement("a");
   link.href=url; link.download="stocksmart-sales-report.csv"; link.click(); URL.revokeObjectURL(url);
 };
 if(loading&&!report) return <div className="panel detail-loading" role="status">Loading sales report…</div>;
 if(error&&!report) return <div className="panel detail-error" role="alert"><p>{error}</p><button type="button" className="secondary-btn" onClick={onRetry}>Retry</button></div>;
 if(selectedSale) return <SaleDetails sale={selectedSale} onBack={()=>setSelectedSale(null)}/>;

 return <><div className="page-intro"><div><h2>Sales performance</h2><p>Review sales, GST and profit from recorded transactions.</p></div><div className="button-row"><span className="date-pill"><CalendarDays size={15}/> {complete?"Complete report":report?.period?.mode==="date"?report.period.from:"Last seven days"}</span><button type="button" className="secondary-btn" onClick={exportCsv}>Export CSV</button></div></div>
 <div className="toolbar report-toolbar"><label>From <input type="date" value={from} onChange={e=>setFrom(e.target.value)} disabled={complete}/></label><label>To <input type="date" value={to} onChange={e=>setTo(e.target.value)} disabled={complete}/></label><label className="check-filter"><input type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/> Complete report</label><button type="button" className="secondary-btn" onClick={applyPeriod}>Apply</button></div>
 {error&&<div className="panel detail-error sale-report-error" role="alert"><p>{error}</p><button type="button" className="secondary-btn" onClick={onRetry}>Retry</button></div>}
 <div className="stats-grid report-stats">
   <StatCard label="Sales total" value={money(totals.totalSales??report?.totalSales??0)} sub="Taxable revenue plus GST · view transactions" Icon={IndianRupee} isActive={selectedMetric==="sales"} onClick={()=>setSelectedMetric(selectedMetric==="sales"?null:"sales")}/>
   <StatCard label="Taxable amount" value={money(totals.taxableAmount??report?.taxableAmount??0)} sub="Before GST · view breakdown" Icon={ChartNoAxesCombined} tone="purple" isActive={selectedMetric==="taxable"} onClick={()=>setSelectedMetric(selectedMetric==="taxable"?null:"taxable")}/>
   <StatCard label="GST collected" value={money(totals.totalGST??report?.totalGST??0)} sub={`CGST ${money(totals.cgstAmount||0)} · SGST ${money(totals.sgstAmount||0)} · IGST ${money(totals.igstAmount||0)}`} Icon={ShieldCheck} tone="green" isActive={selectedMetric==="gst"} onClick={()=>setSelectedMetric(selectedMetric==="gst"?null:"gst")}/>
   <StatCard label="Profit" value={money(totals.totalProfit??report?.totalProfit??0)} sub="View revenue, costs and profit" Icon={TrendingUp} tone="orange" isActive={selectedMetric==="profit"} onClick={()=>setSelectedMetric(selectedMetric==="profit"?null:"profit")}/>
 </div>
 {selectedMetric&&<SalesMetricDetails metric={selectedMetric} rows={rows} onSelect={openSale}/>}
 <div className="table-wrap"><div className="table-title"><h3>Sales details</h3><span>{rows.length} records · select a row for details</span></div><table><thead><tr><th>DATE</th><th>PRODUCT</th><th>QTY</th><th>UNIT PRICE</th><th>TAXABLE</th><th>GST</th><th>PROFIT</th></tr></thead><tbody>{rows.map((sale,index)=><tr key={sale._id||index} className="clickable-data-row" role="button" tabIndex={0} aria-label={`View sale details for ${sale.productName||sale.product?.name||"product"}`} onClick={()=>openSale(sale)} onKeyDown={event=>{if(event.target!==event.currentTarget)return;if(event.key==="Enter"||event.key===" "){event.preventDefault();openSale(sale)}}}><td>{sale.date?new Date(sale.date).toLocaleDateString("en-IN"):"—"}</td><td><b>{sale.productName||sale.product?.name||"Product"}</b></td><td>{number(sale.quantity)}</td><td>{money(sale.unitPrice)}</td><td>{money(sale.taxableAmount??sale.taxable)}</td><td>{money(sale.gstAmount??sale.gst)}</td><td className="positive">{money(sale.profit)}</td></tr>)}</tbody></table>{!rows.length&&<Empty icon={ChartNoAxesCombined} title="No sales data yet" text="Sales will appear here after you record sale movements."/>}</div></>;
}

function SalesMetricDetails({metric,rows,onSelect}) {
 const headings={
   sales:["DATE","PRODUCT","QTY","TAXABLE","GST","SALES TOTAL"],
   taxable:["DATE","PRODUCT","QTY","UNIT PRICE","TAXABLE"],
   gst:["DATE","PRODUCT","GST RATE","CGST","SGST","IGST","GST TOTAL"],
   profit:["DATE","PRODUCT","QTY","REVENUE EX GST","COST OF GOODS SOLD","PROFIT"]
 };
 const columns={
   sales:row=>[row.date?new Date(row.date).toLocaleDateString("en-IN"):"—",row.productName||row.product?.name||"Product",number(row.quantity),money(row.taxableAmount),money(row.gstAmount),money((row.taxableAmount||0)+(row.gstAmount||0))],
   taxable:row=>[row.date?new Date(row.date).toLocaleDateString("en-IN"):"—",row.productName||row.product?.name||"Product",number(row.quantity),money(row.unitPrice),money(row.taxableAmount)],
   gst:row=>[row.date?new Date(row.date).toLocaleDateString("en-IN"):"—",row.productName||row.product?.name||"Product",row.gstRate==null?"—":`${number(row.gstRate)}%`,row.taxBreakdownAvailable?money(row.cgst):"Not recorded",row.taxBreakdownAvailable?money(row.sgst):"Not recorded",row.taxBreakdownAvailable?money(row.igst):"Not recorded",money(row.gstAmount)],
   profit:row=>[row.date?new Date(row.date).toLocaleDateString("en-IN"):"—",row.productName||row.product?.name||"Product",number(row.quantity),money(row.taxableAmount),money(row.costOfGoodsSold),money(row.profit)]
 };
 const titles={sales:"Sales total breakdown",taxable:"Taxable amount by transaction",gst:"GST collected by component",profit:"Revenue and profit by transaction"};
 return <section className="table-wrap metric-detail">
   <div className="table-title"><h3>{titles[metric]}</h3><span>Choose a transaction to see full details</span></div>
   <table><thead><tr>{headings[metric].map(heading=><th key={heading}>{heading}</th>)}</tr></thead>
     <tbody>{rows.map((row,index)=><tr key={row._id||index} className="clickable-data-row" role="button" tabIndex={0} onClick={()=>onSelect(row)} onKeyDown={event=>{if(event.target!==event.currentTarget)return;if(event.key==="Enter"||event.key===" "){event.preventDefault();onSelect(row)}}}>
       {columns[metric](row).map((value,columnIndex)=><td key={`${row._id||index}-${columnIndex}`}>{value}</td>)}
     </tr>)}</tbody>
   </table>
   {!rows.length&&<Empty icon={ChartNoAxesCombined} title="No transactions to show" text="There are no sales in this report."/>}
 </section>;
}

function SaleDetails({sale,onBack}) {
 const breakdownAvailable=sale.taxBreakdownAvailable;
 return <section className="sale-detail">
   <div className="page-intro">
     <div><button type="button" className="text-btn detail-back" onClick={onBack}>← Back to Sales Report</button><h2>Sale details</h2><p>{sale.date?new Date(sale.date).toLocaleString("en-IN"):"Date unavailable"}</p></div>
   </div>
   <div className="invoice-info-grid">
     <section className="panel invoice-info-card"><h3>Transaction</h3><b>{sale.productName||sale.product?.name||"Product"}</b><span>SKU: {sale.product?.sku||"—"}</span><span>Quantity sold: {number(sale.quantity)}</span>{sale.invoiceNumber&&<span>Invoice: {sale.invoiceNumber}</span>}</section>
   </div>
   <section className="panel sale-tax-breakdown"><h3>GST breakdown</h3>{breakdownAvailable?<div className="sale-detail-values"><span>CGST <b>{money(sale.cgst)}</b></span><span>SGST <b>{money(sale.sgst)}</b></span><span>IGST <b>{money(sale.igst)}</b></span></div>:<p className="muted">Tax component split was not recorded for this stock-movement sale; the stored total GST is shown above.</p>}</section>
   <section className="panel sale-profit-breakdown"><h3>Cost and profit</h3><div className="sale-detail-values"><span>Revenue excluding GST <b>{money(sale.taxableAmount)}</b></span><span>Cost of goods sold <b>{money(sale.costOfGoodsSold)}</b></span><span>Profit <b>{money(sale.profit)}</b></span></div></section>
 </section>;
}

function ProductModal({product,onClose,onSaved,notify}) {
 const [form,setForm]=useState({name:product?.name||"",sku:product?.sku||"",category:product?.category||"Electronics",sellingPrice:product?.sellingPrice!=null?((Number(product.sellingPrice)/100).toFixed(2)):"",lowStockThreshold:product?.lowStockThreshold??5});
 const [loading,setLoading]=useState(false);
 const change=e=>setForm({...form,[e.target.name]:e.target.value});
 const changeSku=e=>setForm({...form,sku:completeSkuCheckDigit(e.target.value,form.category)});
 const changeCategory=e=>setForm({...form,category:e.target.value,sku:completeSkuCheckDigit(form.sku,e.target.value)});
 const submit=async e=>{e.preventDefault();setLoading(true);try{
   const sellingPricePaise=Math.round(Number(form.sellingPrice)*100);
   if(!Number.isSafeInteger(sellingPricePaise)||sellingPricePaise<0) throw new Error("Enter a valid selling price");
   const body={...form,sellingPrice:sellingPricePaise,lowStockThreshold:Number(form.lowStockThreshold)};
   await request(product?`/products/${product._id||product.id}`:"/products",{method:product?"PUT":"POST",body:JSON.stringify(body)});
   onSaved();
 }catch(err){notify(err.message)}finally{setLoading(false)}};
 return <Modal title={product?"Edit product":"Add new product"} subtitle="Product details and stock threshold" onClose={onClose}><form onSubmit={submit} className="modal-form"><label>Product name</label><input name="name" value={form.name} onChange={change} placeholder="e.g. Wireless Mouse" required/><label>SKU</label><input name="sku" value={form.sku} onChange={changeSku} placeholder="e.g. ACC-0001" aria-describedby="sku-helper" required/><small className="form-hint" id="sku-helper">Enter the category prefix and 4-digit code; the check digit is generated automatically.</small><label>Category</label><select name="category" value={form.category} onChange={changeCategory}>{["Electronics","Stationery","Accessories","Other"].map(x=><option key={x}>{x}</option>)}</select><div className="form-two"><div><label>Selling price (₹)</label> <input type="number" min="0" step="0.01" name="sellingPrice" value={form.sellingPrice} onChange={change} required/></div><div><label>Low stock threshold</label><input type="number" min="0" name="lowStockThreshold" value={form.lowStockThreshold} onChange={change} required/></div></div><p className="form-hint">Quantity is managed through stock movements.</p><div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button className="primary-btn" disabled={loading}>{loading?"Saving…":"Save product"}</button></div></form></Modal>;
}

function MovementModal({products,onClose,onSaved,notify}) {
 const [form,setForm]=useState({productId:products[0]?._id||products[0]?.id||"",type:"in",quantity:1,note:"",unitCost:""});
 const [loading,setLoading]=useState(false);
 const submit=async e=>{e.preventDefault();setLoading(true);try{
   const body={type:form.type,quantity:Number(form.quantity),note:form.note};
   if(form.type==="in"||form.type==="adjustment") if(form.unitCost!=="") body.unitCost=Number(form.unitCost);
   await request(`/products/${form.productId}/movements`,{method:"POST",body:JSON.stringify(body)});
   onSaved();
 }catch(err){notify(err.message)}finally{setLoading(false)}};
 return <Modal title="Record stock movement" subtitle="Update product stock with a movement entry" onClose={onClose}><form onSubmit={submit} className="modal-form"><label>Product</label><select value={form.productId} onChange={e=>setForm({...form,productId:e.target.value})} required>{products.map(p=><option key={p._id||p.id} value={p._id||p.id}>{p.name} ({p.sku})</option>)}</select><label>Movement type</label><select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="in">Stock in</option><option value="sale">Sale</option><option value="adjustment">Adjustment</option></select><label>Quantity {form.type==="adjustment"&&<span className="optional">use a negative value to reduce stock</span>}</label><input type="number" min={form.type==="adjustment"?undefined:"1"} value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})} required/>{(form.type==="in"||form.type==="adjustment")&&<><label>Unit cost (₹) <span className="optional">{form.type==="in"?"required":"required only for positive adjustment to empty stock"}</span></label><input type="number" min="0" step="0.01" value={form.unitCost} onChange={e=>setForm({...form,unitCost:e.target.value})} placeholder="Enter unit cost"/></>}<label>Note <span className="optional">optional</span></label><textarea rows="3" value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Add a short note…"/> <div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button className="primary-btn" disabled={loading||!products.length}>{loading?"Saving…":"Save movement"}</button></div></form></Modal>;
}

function Invoices({invoices,onAdd,refresh,notify}) {
  const [selectedInvoice,setSelectedInvoice]=useState(null);
  const [loadingInvoice,setLoadingInvoice]=useState(false);
  const openInvoice=async invoice=>{
    setLoadingInvoice(true);
    try {
      const data=await request(`/invoices/${invoice._id}`);
      setSelectedInvoice(unwrap(data,"invoice")||data.invoice||data);
    } catch(error) {
      notify(error.message);
    } finally {
      setLoadingInvoice(false);
    }
  };

  const exportCsv = () => {
    const header = ["Invoice","Date","Customer","Supply","Status","Taxable","GST","Grand total"];
    const safeCsvValue = (value) => {
      let text = String(value ?? "");
      if (/^[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"','""')}"`;
    };
    const rows = invoices.map(i => [
      i.invoiceNumber,
      i.invoiceDate ? new Date(i.invoiceDate).toISOString().slice(0,10) : "",
      i.customer?.name || "",
      i.supplyType === "inter" ? "Inter-state" : "Intra-state",
      i.status,
      (i.taxableAmount || 0)/100,
      (i.gstAmount || 0)/100,
      (i.grandTotal || 0)/100
    ]);
    const csv = [header,...rows].map(row => row.map(safeCsvValue).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "stocksmart-invoices.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const printInvoice = (invoice) => {
    const win = window.open("", "_blank");
    if (!win) { notify("Allow pop-ups to print or save an invoice"); return; }
    win.opener = null;
    const rows = (invoice.items || []).map(item =>
      `<tr><td>${escapeHtml(item.name)}<br><small>${escapeHtml(item.sku)}</small></td><td>${item.quantity}</td><td>${money(item.unitPrice)}</td><td>${item.gstRate}%</td><td>${money(item.discount)}</td><td>${money(item.taxable)}</td><td>${money(item.cgst)}</td><td>${money(item.sgst)}</td><td>${money(item.igst)}</td><td><b>${money(item.lineTotal)}</b></td></tr>`
    ).join("");
    win.document.write(`<!doctype html><html><head><title>${escapeHtml(invoice.invoiceNumber)}</title><style>body{font-family:Arial,sans-serif;color:#172033;padding:32px}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border-bottom:1px solid #ddd;padding:10px;text-align:left}h1{margin-bottom:4px}.muted{color:#667085}.totals{margin-left:auto;width:320px}.totals div{display:flex;justify-content:space-between;padding:5px 0}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Print Invoice</button><h1>${escapeHtml(invoice.seller?.shopName || "StockSmart Invoice")}</h1><div class="muted">${escapeHtml(invoice.invoiceNumber)} · ${invoice.invoiceDate?new Date(invoice.invoiceDate).toLocaleDateString("en-IN"):"—"} · ${escapeHtml(invoice.status)}</div><p>${escapeHtml(invoice.seller?.address)} ${invoice.seller?.phone?`<br>${escapeHtml(invoice.seller.phone)}`:""} ${invoice.seller?.gstin?`<br>GSTIN ${escapeHtml(invoice.seller.gstin)}`:""}</p><p><b>Bill to:</b> ${escapeHtml(invoice.customer?.name)}<br>${escapeHtml(invoice.customer?.phone)}<br>${escapeHtml(invoice.customer?.address)}<br>${escapeHtml(invoice.customer?.gstin ? "GSTIN "+invoice.customer.gstin : "")}</p><p><b>Supply:</b> ${invoice.supplyType==="inter"?"Inter-state (IGST)":"Intra-state (CGST + SGST)"}<br><b>Place of supply:</b> ${escapeHtml(invoice.placeOfSupply)}</p><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>GST rate</th><th>Discount</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Subtotal</span><b>${money(invoice.subtotal)}</b></div><div><span>Discount</span><b>${money(invoice.discount)}</b></div><div><span>Taxable amount</span><b>${money(invoice.taxableAmount)}</b></div><div><span>CGST</span><b>${money(invoice.cgstAmount)}</b></div><div><span>SGST</span><b>${money(invoice.sgstAmount)}</b></div><div><span>IGST</span><b>${money(invoice.igstAmount)}</b></div><div><span>Grand total</span><b>${money(invoice.grandTotal)}</b></div></div><script>window.onload=()=>window.print()<\/script></body></html>`);
    win.document.close();
  };

  const cancelInvoice = async (invoice) => {
    if(!confirm(`Cancel invoice ${invoice.invoiceNumber}? Its stock will be restored.`)) return;
    try {
      await request(`/invoices/${invoice._id}/cancel`,{method:"POST",body:"{}"});
      notify("Invoice cancelled and stock restored");
      refresh();
    } catch(e) { notify(e.message); }
  };

  if(loadingInvoice) return <div className="invoice-detail-loading" role="status">Loading invoice details…</div>;
  if(selectedInvoice) return <InvoiceDetails invoice={selectedInvoice} onBack={()=>setSelectedInvoice(null)} onPrint={()=>printInvoice(selectedInvoice)}/>;

  return <>
    <div className="page-intro"><div><h2>GST invoices</h2><p>Create, review and print customer invoices.</p></div><div className="button-row"><button className="secondary-btn" onClick={exportCsv}><ChartNoAxesCombined size={15}/> Export CSV</button><button className="primary-btn" onClick={onAdd}><Plus size={17}/> Create invoice</button></div></div>
    <div className="table-wrap"><table><thead><tr><th>INVOICE</th><th>CUSTOMER</th><th>DATE</th><th>SUPPLY</th><th>STATUS</th><th>TOTAL</th><th></th></tr></thead><tbody>{invoices.map(invoice=><tr key={invoice._id} className="invoice-row" onClick={()=>openInvoice(invoice)}><td><button type="button" className="text-btn invoice-number-action" onClick={event=>{event.stopPropagation();openInvoice(invoice)}}>{invoice.invoiceNumber}</button></td><td><b>{invoice.customer?.name}</b><small className="threshold">{invoice.customer?.phone||"No phone"}</small></td><td>{invoice.invoiceDate?new Date(invoice.invoiceDate).toLocaleDateString("en-IN"):"—"}</td><td>{invoice.supplyType==="inter"?"Inter-state":"Intra-state"}</td><td><span className={`status-badge ${invoice.status==="cancelled"?"danger":"good"}`}>{invoice.status}</span></td><td className="price">{money(invoice.grandTotal)}</td><td><div className="row-actions"><button title="Print or save PDF" onClick={event=>{event.stopPropagation();printInvoice(invoice)}}><ChartNoAxesCombined size={15}/></button>{invoice.status!=="cancelled"&&<button title="Cancel invoice" onClick={event=>{event.stopPropagation();cancelInvoice(invoice)}}><X size={15}/></button>}</div></td></tr>)}</tbody></table>{!invoices.length&&<Empty icon={ChartNoAxesCombined} title="No invoices yet" text="Create your first GST invoice."/>}</div>
  </>;
}

function InvoiceDetails({invoice,onBack,onPrint}) {
  const isInterState=invoice.supplyType==="inter";
  return <section className="invoice-detail">
    <div className="page-intro invoice-detail-heading">
      <div>
        <button type="button" className="text-btn invoice-back" onClick={onBack}>← Back to invoices</button>
        <h2>Invoice details</h2>
        <p>Review customer, supply and tax information.</p>
      </div>
      <button type="button" className="primary-btn" onClick={onPrint}><ChartNoAxesCombined size={15}/> Print Invoice</button>
    </div>
    <div className="invoice-summary panel">
      <div><small>INVOICE NUMBER</small><b>{invoice.invoiceNumber}</b></div>
      <div><small>DATE</small><b>{invoice.invoiceDate?new Date(invoice.invoiceDate).toLocaleDateString("en-IN"):"—"}</b></div>
      <div><small>STATUS</small><span className={`status-badge ${invoice.status==="cancelled"?"danger":"good"}`}>{invoice.status}</span></div>
    </div>
    <div className="invoice-info-grid">
      <section className="panel invoice-info-card">
        <h3>Customer</h3>
        <b>{invoice.customer?.name || "—"}</b>
        <span>{invoice.customer?.phone || "No phone provided"}</span>
        <span>{invoice.customer?.address || "No address provided"}</span>
        <span>GSTIN: {invoice.customer?.gstin || "Not provided"}</span>
      </section>
      <section className="panel invoice-info-card">
        <h3>Supply details</h3>
        <b>{isInterState?"Inter-state (IGST)":"Intra-state (CGST + SGST)"}</b>
        <span>Place of supply: {invoice.placeOfSupply || "—"}</span>
      </section>
    </div>
    <div className="table-wrap invoice-detail-table">
      <div className="table-title"><h3>Invoice items</h3><span>{invoice.items?.length || 0} items</span></div>
      <table>
        <thead><tr><th>PRODUCT</th><th>QTY</th><th>UNIT PRICE</th><th>GST RATE</th><th>DISCOUNT</th><th>TAXABLE</th><th>CGST</th><th>SGST</th><th>IGST</th><th>LINE TOTAL</th></tr></thead>
        <tbody>{(invoice.items || []).map((item,index)=><tr key={`${item.product}-${index}`}>
          <td><b>{item.name}</b><small className="threshold">{item.sku}</small></td>
          <td>{number(item.quantity)}</td>
          <td>{money(item.unitPrice)}</td>
          <td>{number(item.gstRate)}%</td>
          <td>{money(item.discount)}</td>
          <td>{money(item.taxable)}</td>
          <td>{money(item.cgst)}</td>
          <td>{money(item.sgst)}</td>
          <td>{money(item.igst)}</td>
          <td><b>{money(item.lineTotal)}</b></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="invoice-totals panel">
      <div><span>Subtotal</span><b>{money(invoice.subtotal)}</b></div>
      <div><span>Discount</span><b>{money(invoice.discount)}</b></div>
      <div><span>Taxable amount</span><b>{money(invoice.taxableAmount)}</b></div>
      <div><span>CGST</span><b>{money(invoice.cgstAmount)}</b></div>
      <div><span>SGST</span><b>{money(invoice.sgstAmount)}</b></div>
      <div><span>IGST</span><b>{money(invoice.igstAmount)}</b></div>
      <div className="grand-total"><span>Grand total</span><b>{money(invoice.grandTotal)}</b></div>
    </div>
    {invoice.note&&<section className="panel invoice-note"><h3>Note</h3><p>{invoice.note}</p></section>}
  </section>;
}

function InvoiceModal({products,onClose,onSaved,notify}) {
  const [customer,setCustomer]=useState({name:"",phone:"",address:"",state:"",gstin:""});
  const [supplyType,setSupplyType]=useState("intra");
  const [placeOfSupply,setPlaceOfSupply]=useState("");
  const [note,setNote]=useState("");
  const [items,setItems]=useState([createInvoiceItem(products[0])]);
  const [loading,setLoading]=useState(false);
  const [idempotencyKey]=useState(() => globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `invoice-${Date.now()}-${Math.random()}`);
  const updateItem=(index,key,value)=>setItems(current=>current.map((item,i)=>i===index?{...item,[key]:value}:item));
  const addItem=()=>setItems(current=>[...current,createInvoiceItem(products[0])]);
  const changeProduct=(index,productId)=>{
    const product=products.find(candidate=>(candidate._id||candidate.id)===productId);
    setItems(current=>current.map((item,i)=>i===index?{
      ...item,
      productId,
      ...(product&&{
        unitPrice:(Number(product.sellingPrice||0)/100).toFixed(2),
        gstRate:String(DEFAULT_GST_RATES[product.category]??0)
      })
    }:item));
  };
  const submit=async e=>{
    e.preventDefault();
    if(!customer.name.trim()) return notify("Customer name is required");
    if(customer.phone&&!/^[6-9]\d{9}$/.test(customer.phone.trim())) return notify("Customer phone must be a valid 10-digit Indian mobile number");
    if(customer.gstin&& !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(customer.gstin.trim().toUpperCase())) return notify("Customer GSTIN must use a valid Indian GSTIN format");
    const invoiceItems=[];
    for(const item of items){
      const quantity=Number(item.quantity);
      const unitPriceRupees=Number(item.unitPrice);
      const discountRupees=Number(item.discount);
      const gstRate=Number(item.gstRate);
      if(!Number.isSafeInteger(quantity)||quantity<=0) return notify("Quantity must be a positive whole number");
      if(item.unitPrice===""||!Number.isFinite(unitPriceRupees)||unitPriceRupees<0) return notify("Unit price must be a valid non-negative amount");
      if(item.discount===""||!Number.isFinite(discountRupees)||discountRupees<0) return notify("Discount must be a valid non-negative amount");
      if(!Number.isSafeInteger(gstRate)||gstRate<0||gstRate>100) return notify("GST rate must be a whole percentage from 0 to 100");
      const unitPrice=Math.round(unitPriceRupees*100);
      const discount=Math.round(discountRupees*100);
      if(!Number.isSafeInteger(unitPrice)||!Number.isSafeInteger(discount)) return notify("Price or discount is too large");
      invoiceItems.push({productId:item.productId,quantity,unitPrice,discount,gstRate});
    }

    setLoading(true);
    try{
      const body={
        customer,
        supplyType,
        placeOfSupply:placeOfSupply||customer.state,
        note,
        items:invoiceItems,
        idempotencyKey
      };
      await request("/invoices",{method:"POST",headers:{"Idempotency-Key":idempotencyKey},body:JSON.stringify(body)});
      onSaved();
    }catch(err){notify(err.message)}finally{setLoading(false)}
  };
  return <Modal title="Create GST invoice" subtitle="Stock is reduced when the invoice is issued" onClose={onClose}>
    <form onSubmit={submit} className="modal-form invoice-form">
      <div className="form-two">
        <div><label htmlFor="invoice-customer-name">Customer name</label><input id="invoice-customer-name" value={customer.name} onChange={e=>setCustomer({...customer,name:e.target.value})} required/></div>
        <div><label htmlFor="invoice-customer-phone">Phone</label><input id="invoice-customer-phone" value={customer.phone} onChange={e=>setCustomer({...customer,phone:e.target.value})}/></div>
      </div>
      <label htmlFor="invoice-customer-address">Customer address</label><input id="invoice-customer-address" value={customer.address} onChange={e=>setCustomer({...customer,address:e.target.value})}/>
      <div className="form-two">
        <div><label htmlFor="invoice-customer-state">State / place of supply</label><input id="invoice-customer-state" value={customer.state} onChange={e=>{setCustomer({...customer,state:e.target.value});setPlaceOfSupply(e.target.value)}}/></div>
        <div><label htmlFor="invoice-customer-gstin">Customer GSTIN</label><input id="invoice-customer-gstin" value={customer.gstin} onChange={e=>setCustomer({...customer,gstin:e.target.value.toUpperCase()})} maxLength="15"/></div>
      </div>
      <div className="form-two">
        <div><label htmlFor="invoice-supply-type">Supply type</label><select id="invoice-supply-type" value={supplyType} onChange={e=>setSupplyType(e.target.value)}><option value="intra">Intra-state (CGST + SGST)</option><option value="inter">Inter-state (IGST)</option></select></div>
        <div><label htmlFor="invoice-place-of-supply">Place of supply</label><input id="invoice-place-of-supply" value={placeOfSupply} onChange={e=>setPlaceOfSupply(e.target.value)}/></div>
      </div>
      <div className="invoice-items">
        <div className="invoice-items-head"><b>Invoice items</b><button type="button" className="text-btn" onClick={addItem}><Plus size={14}/> Add item</button></div>
        <p className="invoice-pricing-hint">Unit prices are GST-exclusive; the selected GST rate is added to the taxable amount.</p>
        {items.map((item,index)=><div className="invoice-item" key={index}>
          <div className="invoice-field invoice-product-field">
            <label htmlFor={`invoice-item-${index}-product`}>Product</label>
            <select id={`invoice-item-${index}-product`} value={item.productId} onChange={e=>changeProduct(index,e.target.value)} required>
              {products.map(product=><option key={product._id||product.id} value={product._id||product.id}>{product.name} ({product.quantity} in stock)</option>)}
            </select>
          </div>
          <div className="invoice-field">
            <label htmlFor={`invoice-item-${index}-quantity`}>Quantity</label>
            <input id={`invoice-item-${index}-quantity`} type="number" min="1" step="1" value={item.quantity} onChange={e=>updateItem(index,"quantity",e.target.value)} required/>
          </div>
          <div className="invoice-field">
            <label htmlFor={`invoice-item-${index}-unit-price`}>Unit Price (₹)</label>
            <input id={`invoice-item-${index}-unit-price`} type="number" min="0" step="0.01" value={item.unitPrice} onChange={e=>updateItem(index,"unitPrice",e.target.value)} required/>
          </div>
          <div className="invoice-field">
            <label htmlFor={`invoice-item-${index}-gst-rate`}>GST Rate (%)</label>
            <input id={`invoice-item-${index}-gst-rate`} type="number" min="0" max="100" step="1" value={item.gstRate} onChange={e=>updateItem(index,"gstRate",e.target.value)} required/>
          </div>
          <div className="invoice-field">
            <label htmlFor={`invoice-item-${index}-discount`}>Discount (₹)</label>
            <input id={`invoice-item-${index}-discount`} type="number" min="0" step="0.01" value={item.discount} onChange={e=>updateItem(index,"discount",e.target.value)} required/>
          </div>
          {items.length>1&&<button type="button" className="invoice-remove-item" aria-label={`Remove invoice item ${index+1}`} onClick={()=>setItems(current=>current.filter((_,i)=>i!==index))}><X size={15}/></button>}
        </div>)}
      </div>
      <label htmlFor="invoice-note">Note</label><textarea id="invoice-note" rows="2" value={note} onChange={e=>setNote(e.target.value)} />
      <div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button className="primary-btn" disabled={loading||!products.length}>{loading?"Creating…":"Create invoice"}</button></div>
    </form>
  </Modal>;
}

function Modal({title,subtitle,onClose,children}) {return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="modal"><div className="modal-head"><div><h3>{title}</h3><p>{subtitle}</p></div><button onClick={onClose}><X size={19}/></button></div>{children}</div></div>}
export default App;
