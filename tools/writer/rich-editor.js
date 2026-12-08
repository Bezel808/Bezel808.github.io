// Milkdown supplies the editor, shortcuts, menus, history and block manipulation.
// This adapter only connects it to our private image store and draft autosave.
import {CrepeBuilder} from '@milkdown/crepe/builder';
import {blockEdit} from '@milkdown/crepe/feature/block-edit';
import {cursor} from '@milkdown/crepe/feature/cursor';
import {imageBlock} from '@milkdown/crepe/feature/image-block';
import {linkTooltip} from '@milkdown/crepe/feature/link-tooltip';
import {listItem} from '@milkdown/crepe/feature/list-item';
import {placeholder} from '@milkdown/crepe/feature/placeholder';
import {toolbar} from '@milkdown/crepe/feature/toolbar';
import {table} from '@milkdown/crepe/feature/table';
import {latex} from '@milkdown/crepe/feature/latex';
import {codeMirror} from '@milkdown/crepe/feature/code-mirror';
import {insert,replaceAll} from '@milkdown/kit/utils';
import {editorViewCtx,editorViewOptionsCtx,parserCtx} from '@milkdown/kit/core';

export async function createRichEditor({root,markdown='',onChange=()=>{},onUpload}){
 let ready=false;
 const editor=new CrepeBuilder({root,defaultValue:markdown})
  .addFeature(cursor)
  .addFeature(listItem)
  .addFeature(placeholder,{text:'开始写作，或输入 / 插入内容…',mode:'block'})
  .addFeature(linkTooltip,{inputPlaceholder:'粘贴链接…',confirmButton:'确定'})
  .addFeature(imageBlock,{onUpload,inlineUploadButton:'上传图片',inlineUploadPlaceholderText:'或粘贴图片链接',blockUploadButton:'上传图片',blockConfirmButton:'确定',blockUploadPlaceholderText:'或粘贴图片链接',blockCaptionPlaceholderText:'添加图片说明…'})
  .addFeature(blockEdit,{textGroup:{label:'文字',text:{label:'正文'},h1:{label:'一级标题'},h2:{label:'二级标题'},h3:{label:'三级标题'},h4:null,h5:null,h6:null,quote:{label:'引用'},divider:{label:'分割线'}},listGroup:{label:'列表',bulletList:{label:'项目列表'},orderedList:{label:'编号列表'},taskList:{label:'待办清单'}},advancedGroup:{label:'内容',image:{label:'图片'},codeBlock:{label:'代码'},table:{label:'表格'},math:{label:'公式'}}})
  .addFeature(toolbar)
  .addFeature(table)
  .addFeature(codeMirror)
  .addFeature(latex);
 editor.editor.config(ctx=>ctx.update(editorViewOptionsCtx,options=>({...options,attributes:{...options.attributes,role:'textbox','aria-label':'文章正文'}})));
 // Chat and document apps may copy a Markdown table as HTML inside a code block.
 editor.editor.config(ctx=>ctx.update(editorViewOptionsCtx,options=>({
  ...options,
  handlePaste(view,event,slice){
   const text=event.clipboardData?.getData('text/plain')?.trim();
   if(view.editable && !view.state.selection.$from.parent.type.spec.code && text?.startsWith('|') && text.includes('\n')){
    const doc=ctx.get(parserCtx)(text);
    if(doc?.childCount===1 && doc.firstChild.type.name==='table'){
     view.dispatch(view.state.tr.replaceSelectionWith(doc.firstChild).scrollIntoView());
     return true;
    }
   }
   return options.handlePaste?.(view,event,slice)??false;
  },
 })));
 editor.on(listener=>listener.updated((_ctx,doc,previous)=>{if(ready&&!doc.eq(previous))onChange();}));
 await editor.create();ready=true;
 return {
  getMarkdown:()=>editor.getMarkdown(),
  setReadonly:value=>editor.setReadonly(value),
  insertImage:(url,alt='')=>{editor.editor.action(insert(`\n\n![${alt.replace(/[\[\]\\\n\r]/g,'')}](${url})\n\n`));onChange();},
  replace:markdown=>editor.editor.action(replaceAll(markdown)),
  focus:()=>editor.editor.action(ctx=>ctx.get(editorViewCtx).focus()),
  // Exposed to integration tests so they exercise Milkdown's actual input rules.
  editor:editor.editor,
  destroy:async()=>{ready=false;await editor.destroy();},
 };
}
