import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {purgeProfileExpired} from '../community/release/account-retention-reviewed.mjs';
const db=new DatabaseSync(':memory:');
try{
 db.exec(await readFile(new URL('../profile-photo/migrations/0001_scope_bff.sql',import.meta.url),'utf8'));
 db.exec("CREATE TABLE sitehome_account_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER);");db.prepare("INSERT INTO sitehome_account_sessions VALUES(?,?)").run("unchanged",1);
 const now=1000;
 const pending=db.prepare('INSERT INTO siteprofile_pending VALUES(?,?,?,?,?,?)'),session=db.prepare('INSERT INTO siteprofile_session VALUES(?,?,?,?)');
 for(let i=0;i<101;i++){pending.run('p'+i,'state','verifier','nonce','fixture',now-1);session.run('s'+i,'fixture','sealed',now-1);}
 pending.run('fresh','state','verifier','nonce','fixture',now+1);session.run('fresh','fixture','sealed',now+1);
 const wrap={prepare(sql){return{bind(...args){return{run(){return db.prepare(sql).run(...args)}}}}},async batch(stmts){db.exec('BEGIN');try{for(const s of stmts)s.run();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e}}};
 await purgeProfileExpired(wrap,now);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM siteprofile_pending').get().n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM siteprofile_session').get().n,2);
 await purgeProfileExpired(wrap,now);
 assert.deepEqual(db.prepare('SELECT digest FROM siteprofile_pending').all().map(r=>r.digest),['fresh']);
 assert.deepEqual(db.prepare('SELECT digest FROM siteprofile_session').all().map(r=>r.digest),['fresh']);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sitehome_account_sessions').get().n,1);
 console.log('PASS profile cleanup bounded 100 rows/table, fresh authority and existing account prefix unaffected');
}finally{db.close();}
