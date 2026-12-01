export default function BrandSide() {
  return (
    <div className="auth-brand">
      <div className="float-chips" aria-hidden="true">
        <span className="float-chip" style={{ top: '14%', right: '10%' }}>AF-0114</span>
        <span className="float-chip" style={{ top: '34%', right: '26%', animationDelay: '-2.5s' }}>AF-0102</span>
        <span className="float-chip" style={{ top: '55%', right: '8%', animationDelay: '-5s' }}>AF-0103</span>
        <span className="float-chip" style={{ top: '72%', right: '30%', animationDelay: '-3.8s' }}>AF-0106</span>
      </div>
      <div>
        <div className="logo" style={{ padding: 0 }}>
          <div className="logo-mark">▣</div>AssetFlow
        </div>
        <h2>Every asset accounted for. Every booking conflict-free.</h2>
        <p>One system for asset lifecycles, allocations, shared resources, maintenance approvals and audit cycles.</p>
      </div>
      <div className="auth-points">
        <span>▤&nbsp; Track assets from acquisition to disposal</span>
        <span>⇄&nbsp; Allocate without double-booking conflicts</span>
        <span>◷&nbsp; Reserve rooms & vehicles by time slot</span>
        <span>☑&nbsp; Close audit cycles with auto discrepancy reports</span>
      </div>
    </div>
  );
}
