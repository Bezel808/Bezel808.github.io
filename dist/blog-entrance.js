import {createHouseEntrance} from './house-entrance.js';
import {openBlog} from './blog.js';
export function createBlogEntrance({canvas,camera,house}){
 return createHouseEntrance({canvas,camera,house,opener:document.querySelector('#blog-door'),isOpen:()=>document.body.classList.contains('blog-open'),onOpen:openBlog,labelGap:-10,openOnFirstClick:true});
}
