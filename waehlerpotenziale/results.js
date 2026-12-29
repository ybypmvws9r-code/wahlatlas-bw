"use strict";

// Vote vectors contain all valid votes at index 0, followed by DE.parties.
const Results = (() => {
  function reading(vector, column, basis) {
    const valid = vector?.[0], votes = vector?.[column];
    if (!(valid > 0) || votes == null) return {valid, votes:null, share:null, basis:"–"};
    return {valid, votes, share:100*votes/valid, basis};
  }

  function result(area, column, suffix) {
    const now = "2025"+suffix, then = "2021"+suffix;
    const full = area.votes;
    const urn = area.urn || {};
    const single = key => full[key] ? reading(full[key],column,"Gesamt") : reading(urn[key],column,"Nur Urne");
    const a=single(now), b=single(then);
    const same = full[now] && full[then];
    const x = same ? a : reading(urn[now],column,"Nur Urne");
    const y = same ? b : reading(urn[then],column,"Nur Urne");
    const comparable = x.share != null && y.share != null;
    return {a,b,x,y,difference:comparable ? x.votes-y.votes : null,delta:comparable ? x.share-y.share : null, basis:comparable ? x.basis : "–"};
  }

  function combine(areas) {
    const votes = {};
    for (const year of Object.keys(DE.state)) {
      votes[year] = DE.state[year].map((_,i) => {
        let sum=0;
        for (const area of areas) {
          const value=area.votes[year]?.[i];
          if (value==null) return null;
          sum+=value;
        }
        return sum;
      });
    }
    return {votes};
  }
  return {result,combine};
})();
