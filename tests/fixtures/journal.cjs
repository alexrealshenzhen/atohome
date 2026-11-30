// Synthetic articles used only by tests and local smoke builds; never published.
function article(index, topic = ['craft', 'air', 'design'][index % 3]) {
  const title = [
    ['Inside the workshop: the people behind the process.', 'Dentro del taller: las personas detrás del proceso.'],
    ['A fresh routine for a home with pets.', 'Una rutina fresca para un hogar con mascotas.'],
    ['Designed around the small moments of the day.', 'Diseñado para los pequeños momentos del día.'],
    ['The quiet details behind everyday comfort.', 'Los detalles que acompañan la comodidad diaria.'],
    ['A brighter room for a familiar routine.', 'Una habitación más luminosa para una rutina familiar.'],
    ['Making room for thoughtful design.', 'Dejar espacio para un diseño cuidado.'],
  ][index % 6];
  return {
    slug: `story-${index + 1}`, status: 'published', topic, date: `2026-11-${String(28 - index).padStart(2, '0')}`,
    image: ['assets/factory-02.webp', 'assets/tech-filter.webp', 'assets/living-room.webp'][index % 3],
    locales: Object.fromEntries(['en', 'es'].map((code, i) => [code, {
      title: title[i], description: i ? 'Una mirada a las personas y las decisiones que dan forma a los objetos cotidianos.' : 'A closer look at the people and decisions behind the objects we use every day.',
      imageAlt: i ? 'Un espacio de trabajo en la fábrica' : 'A workspace inside the factory', author: 'atohome',
      blocks: [
        {type: 'paragraph', text: i ? 'Cada producto comienza con una idea. Este texto de prueba representa una historia que se publicará cuando el contenido esté preparado.' : 'Every product begins with an idea. This test text represents a story that will be published when the real editorial content is ready.'},
        {type: 'heading', text: i ? 'Pequeños detalles, pensados en conjunto' : 'Small details, considered together'},
        {type: 'paragraph', text: (i ? 'El cuidado de los detalles ayuda a crear una rutina familiar y agradable. ' : 'Attention to small details helps create a familiar and comfortable routine. ').repeat(12)},
        {type: 'quote', text: i ? 'Un diseño cuidado comienza con decisiones cuidadosas.' : 'Thoughtful design begins with careful choices.'},
        {type: 'list', items: i ? ['Observar la vida cotidiana.', 'Considerar los detalles.'] : ['Look at everyday life.', 'Consider the details.']},
      ],
    }]))
  };
}
module.exports = {article, source: count => ({articles: Array.from({length: count}, (_, index) => article(index))})};
