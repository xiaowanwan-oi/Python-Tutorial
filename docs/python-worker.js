/* Isolated browser-only Python runtime. No teacher data or exam endpoints. */
'use strict';
const INDEX=new URL('./runtime/',self.location.href).href;
let python;
(async()=>{try{importScripts(INDEX+'pyodide.js');python=await loadPyodide({indexURL:INDEX});self.postMessage({type:'ready'});}catch(e){self.postMessage({type:'init-error',error:'无法加载本站的浏览器 Python 环境，请确认 runtime 文件夹已完整发布，并检查网络。'+e.message});}})();
self.onmessage=async e=>{const {id,code,stdin}=e.data;try{python.globals.set('_task_code',code);python.globals.set('_task_input',stdin);const text=python.runPython(`
import io, json, traceback, contextlib
class _LimitedOutput(io.StringIO):
    def write(self, text):
        if self.tell() + len(text) > 12000:
            raise RuntimeError('输出过多，请检查循环是否结束')
        return super().write(text)
_capture = _LimitedOutput()
_lines = iter(_task_input.splitlines())
def _read(prompt=''):
    try:
        return next(_lines)
    except StopIteration:
        raise EOFError('测试输入已用完，请检查 input() 次数')
_ok, _error = True, ''
try:
    with contextlib.redirect_stdout(_capture), contextlib.redirect_stderr(_capture):
        exec(compile(_task_code, '学生程序.py', 'exec'), {'input': _read, '__name__': '__student__'})
except BaseException:
    _ok, _error = False, traceback.format_exc(limit=2)
json.dumps({'ok': _ok, 'stdout': _capture.getvalue(), 'error': _error}, ensure_ascii=False)
`);self.postMessage({id,result:JSON.parse(text)});}catch(e){self.postMessage({id,result:{ok:false,stdout:'',error:e.message}});}};
