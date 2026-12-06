/* ================================================================
   script.js — Portfolio Frontend
   Connects to Node.js backend for the contact form
   ================================================================ */

document.addEventListener('DOMContentLoaded', () => {

  // Load editable projects when the portfolio is served by its Express backend.
  const projectsGrid = document.querySelector('#projectsGrid');
  const read = (url, headers={}) => fetch(url,{headers}).then(response=>response.ok?response.json():null).catch(()=>null);
  const previewToken = sessionStorage.getItem('portfolioAdminToken');
  read(previewToken?'/api/admin/preview':'/api/content',previewToken?{Authorization:'Bearer '+previewToken}:{}).then(data => {
    if(!data)return;
    if (projectsGrid && data.projects) {
      projectsGrid.replaceChildren(...data.projects.map(project => {
        const card = document.createElement('article');
        card.className = 'project-card reveal visible'+(project.featured?' featured':'');
        const preview = document.createElement('div'); preview.className = 'proj-preview';
        const titleKey=String(project.title||'').toLowerCase();const previewImage=project.image||(titleKey==='campusconnect'?'assets/campusconnect-preview.svg':titleKey==='weather app'?'assets/weather-app-preview.svg':'');
        if(previewImage){const image=document.createElement('img');image.className='project-preview-image';image.src=previewImage;image.alt=project.title+' project preview';image.loading='lazy';preview.append(image)}else{const icon = document.createElement('span'); icon.className = 'proj-emoji-center'; icon.textContent = project.emoji || '✦'; preview.append(icon)}
        const body = document.createElement('div'); body.className = 'proj-body';
        const tags = document.createElement('div'); tags.className = 'proj-tags';
        (project.tags || []).forEach(label => { const tag = document.createElement('span'); tag.className = 'ptag'; tag.textContent = label; tags.append(tag); });
        if(project.featured){const tag=document.createElement('span');tag.className='ptag';tag.textContent='Featured';tags.append(tag)}
        const title = document.createElement('h3'); title.className = 'proj-title'; title.textContent = project.title;
        const description = document.createElement('p'); description.className = 'proj-desc'; description.textContent = project.description;
        const links = document.createElement('div'); links.className = 'proj-links';
        [[project.github, '⌥ GitHub →', 'proj-link'], [project.demo, '↗ Live Demo', 'proj-link demo']].forEach(([href, label, className]) => {
          if (!href) return;
          const link = document.createElement('a'); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.className = className; link.textContent = label; links.append(link);
        });
        body.append(tags, title, description, links); card.append(preview, body); return card;
      }));
    }
    const setText=(selector,value)=>{const el=document.querySelector(selector);if(el&&value)el.textContent=value};
    const role=document.querySelector('.hero-role-static');if(role&&data.home.role)role.textContent=data.home.role.replace(/Class of 2028/gi,'2024–2028');
    const editableRoles=document.querySelector('.hero-role-slider');if(editableRoles&&Array.isArray(data.home.roles)&&data.home.roles.length){editableRoles.replaceChildren(...data.home.roles.map((label,index)=>{const slide=document.createElement('span');slide.className='role-slide';slide.textContent=label;slide.style.animationDelay=(index*5)+'s';return slide}));editableRoles.dataset.roleCount=String(data.home.roles.length);editableRoles.style.animationDuration=(data.home.roles.length*5)+'s'}
    setText('.hero-desc',data.home.description);
    const heroName=document.querySelector('.hero-name');if(heroName&&data.home.name)heroName.innerHTML=data.home.name.split(' ').map((part,i)=>i?'<em>'+escapeText(part)+'</em>':escapeText(part)).join('<br>');
    if(data.home.image){const img=document.querySelector('.oval-frame img');if(img)img.src=data.home.image}
    const socialWrap=document.querySelector('.hero-socials .social-links');
    if(socialWrap&&data.socials)socialWrap.replaceChildren(...data.socials.map(s=>{const a=document.createElement('a');a.className='social-link';a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',s.name+' (opens in a new tab)');const icon=socialIcon(s.name);if(icon)a.append(icon);const span=document.createElement('span');span.textContent=s.name;a.append(span);return a}));
    if(data.socials){const linksByName=Object.fromEntries(data.socials.map(s=>[s.name.toLowerCase(),s.url]));document.querySelectorAll('.contact-info a.contact-link,.footer-socials a').forEach(a=>{const name=a.textContent.toLowerCase();if(name.includes('github')&&linksByName.github)a.href=linksByName.github;if(name.includes('linkedin')&&linksByName.linkedin)a.href=linksByName.linkedin;if((name==='x (twitter)'||name==='x')&&linksByName.x)a.href=linksByName.x})}
    const skills=document.querySelector('.skills-categories');if(skills&&Array.isArray(data.skills)){const groups=[{title:'Frontend Systems',icon:'⌘',description:'Programming languages and interface technologies',match:/frontend|programming language/i},{title:'Backend & Storage',icon:'⌁',description:'Services, data stores, APIs, and integrations',match:/backend|database|authentication/i},{title:'AI & Machine Learning',icon:'✳',description:'Machine learning and computer vision technologies',match:/ai & machine learning/i},{title:'Tools & Infrastructure',icon:'↗',description:'Development, version control, and deployment tools',match:/cloud|deployment|developer tools|workflow/i}];const grouped=groups.map(group=>({...group,items:data.skills.filter(item=>group.match.test(item.name||''))}));const knownSlugs={'javascript':'javascript','typescript':'typescript','html':'html5','css':'css3','react':'react','python':'python','java':'coffeescript','node.js':'nodedotjs','express':'express','rest apis':'fastapi','sqlite':'sqlite','sql':'postgresql','tensorflow':'tensorflow','opencv':'opencv','jwt':'jsonwebtokens','bcrypt':'letsencrypt','openweather api':'openweathermap','github pages':'github','render':'render','railway':'railway','git':'git','github':'github','npm':'npm','responsive interfaces':'css3','convolutional neural networks':'pytorch'};const cards=grouped.map(group=>{const card=document.createElement('article');card.className='skills-category';const header=document.createElement('div');header.className='skills-category-heading';const icon=document.createElement('span');icon.className='skills-category-icon';icon.setAttribute('aria-hidden','true');icon.textContent=group.icon;const heading=document.createElement('h3');heading.textContent=group.title;header.append(icon,heading);const description=document.createElement('p');description.className='skills-category-description';description.textContent=group.description;const list=document.createElement('div');list.className='tech-list';group.items.forEach(item=>String(item.details||'').split(',').map(name=>name.trim()).filter(Boolean).forEach(name=>{const label=document.createElement('span');label.className='tech-label';const slug=knownSlugs[name.toLowerCase()];if(slug){const image=document.createElement('img');image.src='https://cdn.simpleicons.org/'+slug;image.alt='';image.loading='lazy';image.onerror=()=>image.remove();label.append(image)}const text=document.createElement('span');text.textContent=name;label.append(text);list.append(label)}));card.append(header,description,list);return card});skills.replaceChildren(...cards)}
    const marquee=document.querySelector('#skillsMarquee .skills-marquee-track');if(marquee&&data.skills){const labels=[...new Set(data.skills.flatMap(skill=>String(skill.details||'').split(',').map(value=>value.trim()).filter(Boolean)))];if(labels.length){marquee.replaceChildren(...[false,true].map(hidden=>{const group=document.createElement('div');group.className='skills-marquee-group';if(hidden)group.setAttribute('aria-hidden','true');labels.forEach(label=>{const span=document.createElement('span');span.textContent=label;group.append(span)});return group}))}}
    const timeline=(selector,items)=>{const container=document.querySelector(selector);if(!container||!items)return;container.replaceChildren(...items.map(item=>{const el=document.createElement('div');el.className='tl-item reveal visible';el.innerHTML='<div class="tl-dot"></div>';const badge=document.createElement('span');badge.className='tl-badge';badge.textContent=item.category||item.organization||item.title;const date=document.createElement('p');date.className='tl-date';date.textContent=item.date||[item.startDate,item.endDate].filter(Boolean).join(' — ');const title=document.createElement('h3');title.className='tl-title';title.textContent=item.title||'';const org=document.createElement('p');org.className='tl-org';org.textContent=item.project?item.organization+' · '+item.project:(item.organization||'');const desc=document.createElement('p');desc.className='tl-desc';desc.textContent=item.description||'';el.append(badge,date,title,org,desc);if(item.achievements){const achievements=document.createElement('p');achievements.className='tl-achievements';achievements.textContent=item.achievements;el.append(achievements)}if(item.tags?.length){const tags=document.createElement('div');tags.className='tl-tags';item.tags.forEach(t=>{const span=document.createElement('span');span.className='tl-tag';span.textContent=t;tags.append(span)});el.append(tags)}const links=document.createElement('div');links.className='proj-links experience-links';[[item.demo,'↗ Live Demo','proj-link demo'],[item.github,'⌥ GitHub →','proj-link'],[item.profileUrl||item.url,item.linkText||'View Profile ↗','profile-link']].forEach(([href,label,className])=>{if(!href)return;const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.className=className;link.textContent=label;links.append(link)});if(links.childElementCount)el.append(links);return el}))};
    timeline('#experience .timeline',data.experience);timeline('#education .timeline',data.education);
    const certs=document.querySelector('.certs-grid');if(certs&&data.achievements)certs.replaceChildren(...data.achievements.map(item=>{const card=document.createElement('div');card.className='cert-card reveal visible';const info=document.createElement('div');info.className='cert-info';const icon=document.createElement('div');icon.className='cert-icon';if(item.certificateImage){const image=document.createElement('img');image.src=item.certificateImage;image.alt=item.title+' certificate';image.style.cssText='width:100%;height:100%;object-fit:cover';icon.replaceChildren(image)}else icon.textContent=item.icon||'✦';const title=document.createElement('p');title.className='cert-name';title.textContent=item.title;const issuer=document.createElement('p');issuer.className='cert-issuer';issuer.textContent=item.issuer||'';const date=document.createElement('p');date.className='cert-date';date.textContent=item.date||'';info.append(title,issuer,date);const certificateUrl=item.url||item.certificateImage;if(certificateUrl){const link=document.createElement('a');link.href=certificateUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='View Certificate →';info.append(link)}card.append(icon,info);return card}));
    setText('.contact-sub',data.contact.description);const mail=document.querySelector('.contact-info .contact-link');if(mail){mail.textContent=data.contact.email;mail.href='mailto:'+data.contact.email}
    document.querySelectorAll('.footer-socials a[href^="mailto:"]').forEach(a=>{a.href='mailto:'+data.contact.email});
    const contactRows=document.querySelectorAll('.contact-info .cinfo-row');if(contactRows[1])contactRows[1].lastChild.textContent=' '+(data.contact.location||'');if(contactRows[2])contactRows[2].lastChild.textContent=' '+(data.contact.education||'');
  });
  function escapeText(value){const node=document.createElement('span');node.textContent=value;return node.innerHTML}
  function socialIcon(name){const key=String(name).toLowerCase().replace(/[^a-z]/g,'');const paths={github:'M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.23.92.1-.72.39-1.21.7-1.49-2.47-.28-5.07-1.24-5.07-5.5 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.53.23 2.67.11 2.95.72.78 1.15 1.77 1.15 2.99 0 4.27-2.6 5.22-5.08 5.5.4.35.75 1.02.75 2.06v3.06c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z',x:'M18.9 2H22l-6.78 7.75L23.2 22h-6.25l-4.9-7.33L5.64 22H2.5l7.25-8.29L1.8 2h6.4l4.43 6.76L18.9 2Zm-1.1 18h1.73L7.28 3.89H5.42L17.8 20Z',linkedin:'M20.45 2H3.55C2.69 2 2 2.68 2 3.52v16.96c0 .84.69 1.52 1.55 1.52h16.9c.86 0 1.55-.68 1.55-1.52V3.52c0-.84-.69-1.52-1.55-1.52ZM7.93 18.5H4.96V9h2.97v9.5ZM6.45 7.7a1.72 1.72 0 1 1 0-3.44 1.72 1.72 0 0 1 0 3.44ZM19.04 18.5h-2.97v-4.62c0-1.1-.02-2.52-1.54-2.52-1.54 0-1.78 1.2-1.78 2.44v4.7H9.78V9h2.85v1.3h.04c.4-.75 1.37-1.54 2.82-1.54 3.02 0 3.58 1.99 3.58 4.57v5.17Z',leetcode:'M16.1 17.1 12 21.2a6.1 6.1 0 0 1-8.6-8.6l7.3-7.3a1.5 1.5 0 0 1 2.1 2.1l-7.3 7.3a3.1 3.1 0 0 0 4.4 4.4l4.1-4.1a1.5 1.5 0 0 1 2.1 2.1ZM8.2 8.1l4.4-4.4a1.5 1.5 0 0 1 2.1 2.1l-4.4 4.4a1.5 1.5 0 0 1-2.1-2.1Zm2.4 3.1h8.1a1.5 1.5 0 0 1 0 3h-8.1a1.5 1.5 0 0 1 0-3Z'};const path=paths[key];if(!path)return null;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const shape=document.createElementNS('http://www.w3.org/2000/svg','path');shape.setAttribute('d',path);svg.append(shape);return svg}

  // ── 1. CUSTOM CURSOR ─────────────────────────────────────────
  const cursor     = document.getElementById('cursor');
  const cursorRing = document.getElementById('cursorRing');

  // Certificate direct open handler
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('section#certifications a[href$=".pdf"], section#certifications a[href$=".jpg"]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const url = link.href;
        window.open(url, '_blank');
      });
    });
  });

  document.addEventListener('mousemove', e => {
    cursor.style.left     = e.clientX + 'px';
    cursor.style.top      = e.clientY + 'px';
    cursorRing.style.left = e.clientX + 'px';
    cursorRing.style.top  = e.clientY + 'px';
  });

  document.querySelectorAll('a,button,.skill-card,.cert-card,.project-card').forEach(el => {
    el.addEventListener('mouseenter', () => {
      cursor.style.transform = 'translate(-50%,-50%) scale(2.2)';
      cursorRing.style.opacity = '0.2';
    });
    el.addEventListener('mouseleave', () => {
      cursor.style.transform = 'translate(-50%,-50%) scale(1)';
      cursorRing.style.opacity = '0.5';
    });
  });


  // ── 2. SCROLL REVEAL ─────────────────────────────────────────
  const revealEls = document.querySelectorAll('.reveal,.reveal-left,.reveal-right,.tl-item');

  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('visible'), i * 70);
        revealObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.10 });

  revealEls.forEach(el => revealObs.observe(el));


  // ── 3. NAV — SCROLL SHADOW + ACTIVE LINK ─────────────────────
  const navbar   = document.getElementById('navbar');
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.nav-links a');
  const navToggle = document.getElementById('navToggle');
  const navMenu = document.getElementById('navLinks');

  const closeMenu = () => {
    navbar.classList.remove('menu-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open navigation menu');
  };

  navToggle.addEventListener('click', () => {
    const isExpanded = navToggle.getAttribute('aria-expanded') === 'true';
    navbar.classList.toggle('menu-open', !isExpanded);
    navToggle.setAttribute('aria-expanded', String(!isExpanded));
    navToggle.setAttribute('aria-label', isExpanded ? 'Open navigation menu' : 'Close navigation menu');
  });

  navMenu.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();
  });

  document.addEventListener('click', event => {
    if (!navbar.contains(event.target)) closeMenu();
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && navbar.classList.contains('menu-open')) {
      closeMenu();
      navToggle.focus();
    }
  });

  window.matchMedia('(min-width: 701px)').addEventListener('change', closeMenu);

  const updateActiveLink = () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);

    let currentSection = '';
    sections.forEach(section => {
      if (window.scrollY >= section.offsetTop - 200) currentSection = section.id;
    });

    navLinks.forEach(link => {
      if (link.getAttribute('href') === '#' + currentSection && currentSection) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  window.addEventListener('scroll', updateActiveLink, { passive: true });
  updateActiveLink();


  // ── 4. CONTACT FORM → POST to /api/contact (local) or Formspree (GitHub Pages) ───────────────────
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    // Check if using Formspree (has action URL)
    const isFormspree = contactForm.action && contactForm.action.includes('formspree.io');

    if (isFormspree) {
      // Formspree mode - form submits naturally
      contactForm.addEventListener('submit', async (e) => {
        const btn = document.getElementById('cf-btn');
        btn.textContent = 'Sending…';
        btn.disabled = true;
        // Formspree will handle the submission
        // Just show sending state, page will redirect on success
      });
    } else {
      // Backend API mode (for local development)
      contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const btn      = document.getElementById('cf-btn');
        const statusEl = document.getElementById('cf-status');
        const name     = document.getElementById('cf-name').value.trim();
        const email    = document.getElementById('cf-email').value.trim();
        const message  = document.getElementById('cf-message').value.trim();

        // Hide previous status
        statusEl.style.display = 'none';
        statusEl.className = 'cf-status';

        // Disable button while submitting
        btn.disabled    = true;
        btn.textContent = 'Sending…';

        try {
          const res  = await fetch('/api/contact', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ name, email, message })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            // ✅ Success
            statusEl.textContent  = data.message;
            statusEl.classList.add('success');
            statusEl.style.display = 'block';
            contactForm.reset();
            btn.textContent = 'Message Sent ✅';
            setTimeout(() => {
              btn.disabled    = false;
              btn.textContent = 'Send Message ✉️';
            }, 4000);
          } else {
            // ❌ Server returned error
            statusEl.textContent   = data.error || 'Something went wrong. Please try again.';
            statusEl.classList.add('error');
            statusEl.style.display = 'block';
            btn.disabled    = false;
            btn.textContent = 'Send Message ✉️';
          }
        } catch (err) {
          // ❌ Network / server offline
          statusEl.textContent   = 'Cannot reach the server. Make sure the backend is running.';
          statusEl.classList.add('error');
          statusEl.style.display = 'block';
          btn.disabled    = false;
          btn.textContent = 'Send Message ✉️';
        }
      });
    }
  }

}); // end DOMContentLoaded
