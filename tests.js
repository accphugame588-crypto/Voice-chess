const {parse}=require('./script.js'),assert=require('assert');
const m=(piece,from,to,flags='n',x={})=>({piece,from,to,flags,...x});
const L=[m('n','g1','f3'),m('p','e2','e4'),m('b','f1','c4','c',{captured:'p'}),m('k','e1','g1','k'),m('k','e1','c1','q'),m('n','b1','d2'),m('n','f3','d2'),m('p','a7','a8','np',{promotion:'q'}),m('p','a7','a8','np',{promotion:'n'})];
const t=(s,n,unsure)=>{const r=parse(s,L,0.9);assert.strictEqual(r.matches.length,n,s);if(unsure!==undefined)assert.strictEqual(!!r.unsure,unsure,s)};
t('Knight to F3.',1,false);t('Pawn to E4',1,false);t('Bishop takes C4',1,false);t('Castle kingside',1);t('Castle queenside',1);
t('Knight to D2',2);t('Knight from B1 to D2',1,false);t('Rook to H5',0);t('night f three',1,false);t('pawn to e for',1,true);t('a8 promote to queen',1);t('a8',2);
assert.strictEqual(parse('yes',L).cmd,'yes');assert.strictEqual(parse('undo',L).cmd,'undo');
console.log('parser: all passed');
