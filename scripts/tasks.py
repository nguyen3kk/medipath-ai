"""Per-role task journals. Run with Python 3.11+ at the repository root."""
import argparse, json, os, re
from pathlib import Path
from datetime import datetime, timezone
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
ROLES = ("AI","FE","BE")
STATES = ("TODO","IN_PROGRESS","BLOCKED","REVIEW","DONE")

def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with NamedTemporaryFile(dir=path.parent,delete=False) as out:
        out.write(data)
    os.replace(out.name,path)

def render(root,rows):
    result=[]
    for label,group in [('Toàn bộ việc đã ghi',rows)]+[('Ngày '+str(i),[r for r in rows if r['id'][1]==str(i)]) for i in range(1,5)]+[(role,[r for r in rows if r['role']==role]) for role in ROLES]:
        nums=[sum(r['status']==state for r in group) for state in STATES]
        ratio=f'{100*nums[-1]/len(group):.0f}%' if group else '—'
        result.append('| '+' | '.join(map(str,[label,len(group),*nums,ratio]))+' |')
    lines=['','### Tổng hợp trên nhánh hiện tại','','| Phạm vi | Tổng | '+' | '.join(STATES)+' | Đã nghiệm thu |','|---|---|---|---|---|---|---|---|',*result,'','Chỉ tính các task đã ghi trong bản làm việc này. Chưa đồng bộ đủ ba nhánh thì không dùng để báo cáo tiến độ chung.']
    for day in range(1,5):
        lines+=['',f'### Ngày {day}','','| ID | Vai trò | Việc | Ưu tiên | Trạng thái | Phụ thuộc | Minh chứng |','|---|---|---|---|---|---|---|']
        for r in rows:
            if r['id'][1]==str(day):
                lines.append('| '+' | '.join(r[k].replace('|','&#124;').replace('\n',' ') or '—' for k in ('id','role','title','priority','status','depends','evidence'))+' |')
    return ('\n'.join(lines)+'\n').encode()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['set','sync'])
    parser.add_argument('id',nargs='?')
    parser.add_argument('status',choices=STATES,nargs='?')
    for k in ['title','evidence','depends','approval']:
        parser.add_argument('--'+k)
    parser.add_argument('--priority',choices=['P0','P1','P2'])
    args=parser.parse_args()
    target=ROOT/'TASKS.md'
    head=target.read_bytes().splitlines(keepends=True)[:20]
    if len(head)!=20 or b'scripts/tasks.py' not in head[-1]:
        parser.error('Check the 20-line header before syncing.')
    folder=ROOT/'progress'
    db={}
    for role in ROLES:
        f=folder/(role+'.json')
        db[role]=json.loads(f.read_text(encoding='utf8')) if f.exists() else {}
    if args.action=='set':
        m=re.fullmatch(r'D[1-4]-(AI|FE|BE)-[0-9]{3}',args.id or '')
        if not m or not args.status:parser.error('Expected D1-AI-001 TODO')
        role=m[1]
        old=db[role].get(args.id,{})
        if old.get('status')=='DONE':parser.error('Use a new ID for follow-up work')
        if args.status=='DONE' and (old.get('status')!='REVIEW' or not (args.approval or '').strip()):
            parser.error('DONE requires REVIEW and explicit team confirmation via --approval')
        if args.status in ('REVIEW','BLOCKED') and not (args.evidence or '').strip():
            parser.error('Supply --evidence with test results or blocker')
        r=dict(old,id=args.id,role=role,status=args.status)
        for k in ['title','priority','depends','evidence','approval']:
            r[k]=getattr(args,k) if getattr(args,k) is not None else old.get(k,'')
        if not r['title'].strip() or not r['priority']:parser.error('New tasks require --title and --priority')
        r['history']=old.get('history',[])+[dict(utc=datetime.now(timezone.utc).isoformat(),status=args.status,evidence=r['evidence'],approval=r['approval'])]
        db[role][args.id]=r
        write(folder/(role+'.json'),(json.dumps(db[role],ensure_ascii=False,indent=2)+'\n').encode())
    rows=sorted([r for items in db.values() for r in items.values()],key=lambda r:r['id'])
    write(target,b''.join(head)+(render(ROOT,rows) if rows else b''))
    print(len(rows),'tasks')
if __name__=='__main__':main()
