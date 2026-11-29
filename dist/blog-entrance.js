import {createHouseEntrance} from './house-entrance.js?v=20261130-single-click';
import {openBlog} from './blog.js?v=20261130-single-click';
export function createBlogEntrance({canvas,camera,house}){
 return createHouseEntrance({canvas,camera,house,opener:document.querySelector('#blog-door'),isOpen:()=>document.body.classList.contains('blog-open'),onOpen:openBlog,labelGap:-10});
}
