import {createHouseEntrance} from './house-entrance.js?v=20261201-label-gap';
import {openBlog} from './blog.js?v=20261201-room-names';
export function createBlogEntrance({canvas,camera,house}){
 return createHouseEntrance({canvas,camera,house,opener:document.querySelector('#blog-door'),isOpen:()=>document.body.classList.contains('blog-open'),onOpen:openBlog,labelGap:-10});
}
