// 방문 통계에 무엇을 세는지. 문서를 열 때는 layouts/Page.astro의 <Analytics />가 세고, 그 뒤에 문서를 새로 열지 않고 옮겨 간 것은 ways.ts가 여기에 묻고 센다.

/** 그 주소를 새로 열었을 때 <Analytics />가 보내는 것. 빌드한 페이지의 경로에는 끝에 /가 붙는다. 다르게 보내면 같은 페이지가 통계에서 둘로 갈라진다 */
export const viewOf = (path: string) => (path === '/' ? { route: '/', path } : { route: '/[path]/', path: path + '/' });

/** 돌려주는 함수는 화면이 바뀔 때마다 부르고, 셀 것이면 참이다. path: 보이는 페이지의 경로, under: 팝업 아래의 페이지의 경로. 팝업이 없으면 둘이 같다 */
export const counter = () => {
  let last = '', stays = ''; // stays: 세고 나서 화면을 떠나지 않은 페이지. 팝업이 그 위에 떠 있을 수 있다
  return (path: string, under: string) => {
    if (path === last) return false;
    const closed = path === stays;
    last = path;
    stays = path === under || stays === under ? under : '';
    return !closed;
  };
};
